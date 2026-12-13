const test = require('node:test');
const assert = require('node:assert/strict');
const { Run, cell, gate, maps, stats, neighbors, routes, difficulties, normal } = require('../src/game.js');

function finish(g) {
  let ticks = 0;
  while (g.phase === 'fight' && ticks++ < 18000) g.tick();
  assert.notEqual(g.phase, 'fight', 'wave timed out');
}

test('all maps have 20 fixed waves, available forms and accurate rewards', () => {
  assert.deepEqual(
    maps.map((m) => m.forms),
    [3, 5, 7, 8, 8, 8]
  );
  for (const map of maps) {
    assert.equal(map.waves.length, 20);
    assert.ok(map.build.length > 130);
    for (const { wave, budget, roster } of map.waves) {
      assert.ok(wave.length > 0);
      assert.equal(
        wave.reduce((sum, e) => sum + e.bounty, 0),
        budget
      );
      assert.equal(
        roster.reduce((sum, p) => sum + p.size, 0),
        wave.length
      );
      for (const e of wave) assert.ok(e.door < map.entrances.length && e.hp > 0);
    }
  }
});

test('difficulty changes forecast and combat health together without changing Normal', () => {
  const expected = { Easy: 17, Normal: 22, Hard: 26, Expert: 31 };
  for (const mode of difficulties) {
    const g = new Run(0, undefined, mode);
    assert.equal(g.wave.roster[0].hp, expected[mode.name]);
    g.start();
    while (!g.enemies.length) g.tick();
    assert.equal(g.enemies[0].life, expected[mode.name]);
  }
  assert.equal(new Run().wave.roster[0].hp, 22);
});

test('preview agrees with four-way routing, including shared paths and blocked entrances', () => {
  for (let m = 0; m < maps.length; m++) {
    const g = new Run(m);
    for (const [id, p] of g.previews) {
      const built = new Map([[id, true]]);
      assert.deepEqual(p, routes(g.map, built));
      if (!p) continue;
      for (const [door, path] of p.entries()) {
        assert.equal(path[0], g.map.entrances[door]);
        assert.equal(path.at(-1), gate);
        assert.ok(!path.includes(id));
        for (let i = 1; i < path.length; i++) {
          assert.ok(neighbors[path[i - 1]].includes(path[i]));
          assert.ok(g.map.open.includes(path[i]));
        }
      }
    }
    assert.equal(g.plant(cell(1, 10)), false);
    assert.deepEqual(g.blocked.get(cell(1, 10)), [g.map.entrances[0]]);
    assert.equal(g.gold, 50);
    const id = g.paths[0][4],
      predicted = g.previews.get(id);
    assert.ok(g.plant(id));
    assert.deepEqual(g.paths, predicted);
  }
});

test('planning is reversible, including sales, and crossing a wave commits gold', () => {
  const g = new Run(),
    id = cell(10, 4);
  assert.ok(g.plant(id));
  assert.equal(g.upgrade(id, 4), false);
  assert.ok(g.upgrade(id, 1));
  assert.equal(g.upgrade(id, 2), false);
  assert.equal(g.refund(id), 30);
  assert.ok(g.sell(id));
  assert.equal(g.gold, 50);
  assert.ok(g.undo());
  assert.equal(g.gold, 20);
  assert.equal(g.plants.get(id).type, 1);
  assert.ok(g.start());
  assert.equal(g.undo(), false);
  assert.equal(g.plant(cell(2, 7)), false);
  g.pause();
  const elapsed = g.elapsed;
  g.tick();
  assert.equal(g.elapsed, elapsed);
  assert.equal(g.sell(id), false);
  assert.ok(g.upgrade(id, 1));
  assert.equal(g.gold, 0);
  assert.equal(g.refund(id), 35);
  g.pause();
  finish(g);
  assert.equal(g.gold, 26);
  assert.equal(g.phase, 'plan');
  assert.equal(g.undo(), false);
  assert.ok(g.plant(cell(5, 2)));
  assert.ok(g.sell(id));
  assert.equal(g.gold, 51);
  assert.ok(g.undo());
  assert.equal(g.plants.get(id).level, 1);
  assert.ok(g.undo());
  assert.equal(g.gold, 26);
});

test('a survivor deals full damage and its bounty waits until the end of the wave', () => {
  const g = new Run();
  g.start();
  g.tick();
  while (!g.enemies.length) g.tick();
  g.enemies[0].life = 1;
  while (g.hp === 100) g.tick();
  assert.equal(g.hp, 95);
  assert.equal(g.gold, 50);
  finish(g);
  assert.equal(g.gold, 76);
  assert.equal(g.hp, 55);
  g.start();
  finish(g);
  g.start();
  finish(g);
  assert.equal(g.phase, 'lost');
  assert.equal(g.hp, 0);
  assert.equal(g.start(), false);
});

function sandbox(placements) {
  const g = new Run(5);
  g.gold = 2000;
  for (const [c, r, type, level = 0] of placements) {
    const id = cell(c, r);
    assert.ok(g.plant(id));
    for (let i = 0; i <= level; i++) assert.ok(g.upgrade(id, type));
  }
  g.start();
  return g;
}
function target(g, c, r, life = 100) {
  g.spawn(g.wave.wave[0]);
  const e = g.enemies.at(-1);
  Object.assign(e, { x: c, y: r, life, hp: life, resist: {}, bounty: 3 });
  return e;
}

test('Frost and Beacon take the strongest effect without stacking', () => {
  const g = sandbox([
    [3, 4, 1],
    [2, 4, 8],
    [4, 4, 8, 2],
    [3, 5, 6],
    [4, 5, 6, 2],
  ]);
  assert.equal(g.haste(g.plants.get(cell(3, 4))), stats(8, 2).haste);
  const e = target(g, 3, 6);
  e.resist = { 6: 0.4 };
  g.move(
    e,
    0,
    [...g.plants.values()].filter((t) => t.slow)
  );
  assert.equal(e.slow, stats(6, 2).slow * 0.6);
});

test('a Bloom chain uses only the strongest burst on each death', () => {
  const g = sandbox([
    [3, 4, 7],
    [4, 4, 7, 1],
  ]);
  const a = target(g, 3, 5, 1),
    b = target(g, 4, 5, 10),
    c = target(g, 5, 5, 150);
  const gold = g.gold;
  g.strike(a, 10, 1);
  assert.ok(b.life <= 0);
  assert.equal(c.life, 150 - stats(7, 1).burst);
  assert.equal(g.gold, gold + 6);
});

test('Focus locks and ramps, a Beam pierces, and a Mortar strikes the original spot', () => {
  const g = sandbox([
    [3, 4, 2],
    [4, 4, 4],
    [5, 5, 3],
  ]);
  const [focus, beam, mortar] = g.plants.values();
  const a = target(g, 4, 5, 300),
    b = target(g, 4, 6),
    c = target(g, 5, 6);
  g.fire(focus, 0);
  assert.equal(focus.lock, a);
  const life = a.life;
  g.fire(focus, 3);
  assert.equal(life - a.life, focus.damage * 5);
  g.fire(beam, 0);
  assert.equal(b.life, 100 - beam.damage);
  assert.equal(c.life, 100);
  g.fire(mortar, 0);
  const s = g.shells[0];
  const aim = [s.x, s.y];
  b.x = 8;
  assert.deepEqual([s.x, s.y], aim);
  g.blast(s, s.radius, s.damage, 3);
  assert.equal(b.life, 100 - beam.damage);
  assert.equal(c.life, 100 - mortar.damage);
});

test('Venom favors a fresh target and continues after the target leaves range', () => {
  const g = sandbox([[3, 4, 5]]);
  const a = target(g, 3, 5),
    b = target(g, 3, 6);
  const t = g.plants.get(cell(3, 4));
  g.fire(t, 0);
  g.fire(t, 1);
  assert.equal(a.poisonTime, 4);
  assert.equal(b.poisonTime, 4);
  a.resist = { 5: 0.5 };
  g.move(a, 1, []);
  assert.equal(a.life, 100 - t.damage - t.dot * 0.5);
});

test('four upgrades after specialization, with no switch or fifth upgrade', () => {
  for (let kind = 1; kind <= 8; kind++) {
    const g = sandbox([[3, 4, kind, 4]]),
      id = cell(3, 4);
    assert.equal(g.upgrade(id, kind), false);
    assert.equal(g.upgrade(id, kind === 1 ? 2 : 1), false);
    assert.equal(g.plants.get(id).level, 4);
  }
});

// Recorded solutions. Buy from left to right with earned gold only, improving
// each investment to the listed level before moving on. No retries or debug cash.
const solutions = [
  [
    [10, 4],
    [12, 4],
    [14, 4],
    [16, 4],
    [10, 5],
  ],
  [
    [13, 4, 4],
    [12, 4, 4],
    [13, 5, 4],
    [14, 4, 4],
    [15, 4, 2],
  ],
  [
    [15, 2],
    [15, 4, 4],
    [14, 2, 2],
    [16, 2, 6, 2],
    [17, 2, 2],
  ],
  [
    [11, 4],
    [10, 5, 2],
    [15, 3, 2],
    [17, 3, 2],
    [12, 5],
  ],
  [
    [17, 4, 0],
    [18, 4, 0],
    [15, 3],
    [15, 2, 4],
    [14, 2, 2],
    [16, 2, 2],
    [17, 2, 6],
  ],
  [
    [14, 2],
    [13, 2, 2],
    [16, 2, 2],
    [17, 2, 6, 2],
    [16, 4, 2],
  ],
];
for (const [m, plan] of solutions.entries())
  for (const mode of difficulties)
    test(maps[m].name + ' can be cleared on ' + mode.name, () => {
      const g = new Run(m, undefined, mode);
      let next = 0;
      for (let i = 0; i < 20; i++) {
        while (next < plan.length) {
          const [c, r, type = 1, level = 4] = plan[next],
            id = cell(c, r);
          if (!g.plants.has(id) && !g.plant(id)) break;
          if (!type) {
            next++;
            continue;
          }
          const t = g.plants.get(id);
          while ((!t.type || t.level < level) && g.upgrade(id, type)) {}
          if (!t.type || t.level < level) break;
          next++;
        }
        assert.ok(g.start());
        finish(g);
        if (mode === normal) assert.equal(g.hp, 100, 'leak on wave ' + (i + 1));
      }
      assert.equal(g.phase, 'won');
    });
