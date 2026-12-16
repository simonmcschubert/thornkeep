const test = require('node:test');
const assert = require('node:assert/strict');
const {
  Run, cell, edgeTile, x, y, width, height, maps, stats, towers, neighbors, routes, difficulties, normal,
} = require('../src/game.js');

function finish(g) {
  let ticks = 0;
  while (g.phase === 'fight' && ticks++ < 18000) g.tick();
  assert.notEqual(g.phase, 'fight', 'wave timed out');
}

test('all maps have 20 fixed waves, available forms and accurate rewards', () => {
  assert.deepEqual(
    maps.map((m) => m.forms),
    [3, 5, 7, 9, 11, ...Array(25).fill(12)]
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
      for (const e of wave) {
        assert.ok(Number.isInteger(e.door) && e.door >= 0 && e.door < map.entrances.length);
        assert.ok(e.hp > 0);
      }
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

test('the approach uses 4× until just before contact, preserving ticks, pauses and rewards', () => {
  for (const speed of [1, 2, 4]) {
    const g = new Run();
    const id = cell(10, 4);
    g.plant(id);
    g.upgrade(id, 1);
    g.start();
    assert.ok(Math.abs(g.advanceFrame(1, speed) - 4) < 1e-8);
    g.pause();
    assert.equal(g.advanceFrame(5, speed), 0);
    g.pause();
    g.advanceFrame(1.3, speed);
    assert.equal(g.approaching, false);
    assert.equal(g.enemies[0].life, g.enemies[0].hp);
    assert.ok(Math.abs(g.advanceFrame(0.25, speed) - speed / 4) < 1e-8);
    g.advanceFrame(60, speed);
    assert.equal(g.phase, 'plan');
    assert.equal(g.hp, 100);
    assert.equal(g.gold, 46);
    assert.equal(g.statistics.last[0].kills, 9);
    g.start();
    assert.ok(Math.abs(g.advanceFrame(0.125, speed) - 0.5) < 1e-8);
  }
});

test('a live build ends the approach and an empty lane slows before the nest', () => {
  const g = new Run();
  g.start();
  g.advanceFrame(1, 1);
  assert.ok(g.approaching);
  assert.ok(g.plant(cell(3, 10)));
  assert.ok(Math.abs(g.advanceFrame(0.25, 1) - 0.25) < 1e-8);
  const empty = new Run();
  empty.start();
  empty.advanceFrame(5, 1);
  assert.equal(empty.approaching, false);
  assert.equal(empty.hp, 100);
  assert.ok(empty.enemies[0].left <= 6);
});

test('a single Bud can split the First Hollow rush that beats a wave 12 defense', () => {
  function defend(reroute) {
    const g = new Run();
    g.waveIndex = 18;
    for (const w of g.map.waves.slice(0, 11)) g.gold += w.budget;
    for (const [col, type, levels] of [[10, 1, 5], [12, 2, 5], [14, 3, 2]]) {
      const id = cell(col, 4);
      assert.ok(g.plant(id));
      for (let i = 0; i < levels; i++) assert.ok(g.upgrade(id, type));
    }
    if (reroute) assert.ok(g.plant(cell(9, 4)));
    g.start();
    finish(g);
    return g.hp;
  }
  assert.equal(defend(false), 70);
  assert.equal(defend(true), 100);
});

test('each 18 × 11 clearing has its own exterior nest and burrows with one way onto the board', () => {
  assert.deepEqual([width, height], [18, 11]);
  const field = Array.from({ length: width * height }, (_, i) => cell(i % width, Math.floor(i / width)));
  assert.equal(new Set(maps.map((m) => m.gate)).size, maps.length);
  assert.equal(new Set(maps.map((m) => m.entrances[0])).size, maps.length);
  for (const map of maps) {
    assert.deepEqual([...map.build, ...map.stone, ...map.water].sort(), field.slice().sort());
    for (const id of [...map.entrances, map.gate]) {
      assert.ok(!field.includes(id));
      assert.equal(neighbors[id].length, 1);
      const edge = edgeTile(id);
      assert.ok(field.includes(edge));
      assert.equal(routes(map, new Set([edge])), null);
    }
  }
});

test('enemies spawn at their burrow and damage the nest only after leaving the grid', () => {
  for (const [m, map] of maps.entries()) {
    let leak;
    const g = new Run(m, (kind, origin) => {
      if (kind === 'leak') leak = origin;
    });
    g.start();
    for (const [door, id] of map.entrances.entries()) {
      const hp = g.hp;
      g.spawn({ ...g.wave.wave[0], door, speed: 1 });
      const enemy = g.enemies.at(-1);
      assert.deepEqual([enemy.x, enemy.y], [x(id), y(id)]);
      g.move(enemy, enemy.left - 0.5);
      assert.equal(g.hp, hp);
      g.move(enemy, 0.5);
      assert.equal(g.hp, hp - enemy.harm);
      assert.deepEqual(leak, { x: x(map.gate), y: y(map.gate) });
    }
  }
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
        assert.equal(path.at(-1), g.map.gate);
        assert.ok(!path.includes(id));
        for (let i = 1; i < path.length; i++) {
          assert.ok(neighbors[path[i - 1]].includes(path[i]));
          assert.equal(Math.abs(x(path[i]) - x(path[i - 1])) + Math.abs(y(path[i]) - y(path[i - 1])), 1);
          assert.ok(g.map.open.includes(path[i]));
        }
      }
    }
    const entry = edgeTile(g.map.entrances[0]);
    assert.equal(g.plant(entry), false);
    assert.deepEqual(g.blocked.get(entry), [g.map.entrances[0]]);
    assert.equal(g.gold, 50);
    const id = g.paths[0].find((at) => g.previews.get(at)),
      predicted = g.previews.get(id);
    assert.ok(g.plant(id));
    assert.deepEqual(g.paths, predicted);
  }
});

test('building mid-step reroutes live and future enemies without moving or resetting them', () => {
  const g = new Run();
  assert.ok(g.plant(cell(5, 10)));
  g.start();
  const spec = { ...g.wave.wave[0], speed: 1 };
  g.spawn(spec);
  const [e] = g.enemies;
  g.move(e, 6.25);
  assert.deepEqual([e.x, e.y], [4.25, 9]);
  assert.equal(g.plant(cell(4, 9)), false);
  assert.equal(g.plant(cell(5, 9)), false);
  assert.equal(g.plant(edgeTile(g.map.gate)), false);
  assert.equal(g.gold, 40);

  // Water above (5, 9) and the bud below it force a turn back mid-step.
  const at = cell(6, 9);
  e.life = 11;
  assert.ok(g.plant(at));
  assert.equal(g.gold, 30);
  assert.equal(g.undo(), false);
  assert.deepEqual([e.x, e.y, e.life], [4.25, 9, 11]);
  assert.ok(!e.path.includes(at));
  assert.equal(e.left, e.path.length - 1 - e.walked);
  const left = e.left;
  g.move(e, 0.125);
  assert.deepEqual([e.x, e.y, e.left], [4.125, 9, left - 0.125]);
  g.spawn(spec);
  assert.deepEqual(g.enemies[1].path, g.paths[0]);
  assert.ok(!g.paths[0].includes(at));
  g.pause();
  assert.ok(g.plant(cell(10, 4)));
  assert.equal(g.gold, 20);
  assert.equal(g.phase, 'pause');
  assert.equal(g.sell(at), false);
  g.pause();
  finish(g);
  assert.equal(g.phase, 'plan');
  assert.equal(g.undo(), false);
});

test('a bud cannot trap an enemy even if all entrances would still be connected', () => {
  const g = new Run();
  g.start();
  g.spawn({ ...g.wave.wave[0], speed: 1 });
  const [e] = g.enemies;
  g.move(e, 7);
  assert.deepEqual([e.x, e.y], [5, 9]);
  assert.ok(g.plant(cell(4, 9)));
  assert.ok(g.plant(cell(5, 10)));
  g.pause();
  const exit = cell(6, 9);
  assert.ok(g.previews.get(exit));
  const path = e.path;
  assert.equal(g.plant(exit), false);
  assert.equal(g.gold, 30);
  assert.equal(e.path, path);
  assert.ok(!g.plants.has(exit));
  g.move(e, 2);
  assert.ok(g.plant(exit));
});

test('sales are reversible and refund the full cost including upgrades bought during a wave', () => {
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
  g.pause();
  const elapsed = g.elapsed;
  g.tick();
  assert.equal(g.elapsed, elapsed);
  assert.equal(g.sell(id), false);
  assert.ok(g.upgrade(id, 1));
  assert.equal(g.gold, 0);
  assert.equal(g.refund(id), 50);
  g.pause();
  finish(g);
  assert.equal(g.gold, 26);
  assert.equal(g.phase, 'plan');
  assert.equal(g.undo(), false);
  assert.ok(g.plant(cell(5, 2)));
  assert.ok(g.sell(id));
  assert.equal(g.gold, 66);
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

test('specializations improve their skills at levels 3 and 5', () => {
  const values = (type, key) => [0, 1, 2, 3, 4].map((level) => stats(type, level)[key]);
  assert.deepEqual(values(1, 'followUps'), [1, 1, 2, 2, 3]);
  assert.deepEqual(values(2, 'max'), [5, 5, 6, 6, 7]);
  assert.deepEqual(values(3, 'blast'), [1.5, 1.5, 1.75, 1.75, 2]);
  assert.deepEqual(values(4, 'barbs'), [0, 0.2, 0.35, 0.35, 0.5]);
  assert.deepEqual(values(5, 'duration'), [4, 4, 5, 5, 6]);
  assert.deepEqual(values(6, 'duration'), [2.5, 2.5, 3, 3, 3.5]);
  assert.deepEqual(values(7, 'blast'), [1.45, 1.45, 1.65, 1.65, 1.85]);
  assert.deepEqual(
    values(8, 'pollen').map((n) => Math.round(n * 100)),
    [20, 30, 40, 40, 50]
  );
  assert.deepEqual(values(9, 'finisher'), [0.5, 0.5, 0.75, 0.75, 1]);
  assert.deepEqual(values(10, 'jumps'), [2, 2, 3, 3, 4]);
  assert.deepEqual(values(11, 'digest'), [5, 5, 4, 4, 3]);
  assert.deepEqual(values(12, 'perTile'), [0.1, 0.1, 0.15, 0.15, 0.2]);
});

test('Reaper targets the lowest remaining health, breaking ties by progress and finishing wounded prey', () => {
  const g = sandbox([[3, 4, 9]]);
  const t = g.plants.get(cell(3, 4));
  const leader = target(g, 3, 5, 80);
  Object.assign(leader, { left: 1, hp: 1000 });
  const back = target(g, 3, 6, 60);
  const weak = target(g, 4, 4, 60);
  Object.assign(weak, { left: 2, hp: 120 });
  const outside = target(g, 12, 4, 1);
  g.fire(t, 0);
  assert.equal(weak.life, 60 - t.damage * 1.5);
  assert.deepEqual([leader.life, back.life, outside.life], [80, 60, 1]);
  weak.life = 0;
  g.fire(t, 1);
  assert.equal(back.life, 60 - t.damage);
});

test('Thunder jumps to the nearest fresh target across lanes beyond reach, stopping at its jump limit or a gap', () => {
  const g = sandbox([[3, 4, 10]]);
  const t = g.plants.get(cell(3, 4));
  const a = target(g, 6, 4, 1);
  const b = target(g, 8, 4);
  const c = target(g, 8, 6);
  const d = target(g, 10, 6);
  b.door = 1;
  g.fire(t, 0);
  assert.ok(a.life <= 0);
  assert.deepEqual([b.life, c.life, d.life], [100 - t.damage, 100 - t.damage, 100]);
  a.life = 100;
  c.x = 13;
  g.fire(t, 1 / t.rate);
  assert.deepEqual([a.life, b.life, c.life, d.life], [100 - t.damage, 100 - 2 * t.damage, 100 - t.damage, 100]);
});

test('Flytrap waits for mites and runners, earns their bounty once and digests before biting again', () => {
  const g = sandbox([[3, 4, 11]]);
  const t = g.plants.get(cell(3, 4));
  const gold = g.gold;
  for (const key of ['s', 'b', 'k']) target(g, 4, 4, 1).key = key;
  g.fire(t, 1);
  assert.equal(t.cd, 0);
  const mite = target(g, 4, 4, 5000);
  mite.key = 'a';
  const runner = target(g, 3, 5, 5000);
  Object.assign(runner, { key: 'r', left: 1 });
  g.fire(t, 0);
  assert.equal(runner.life, 0);
  assert.equal(g.gold, gold + 3);
  g.fire(t, 4);
  assert.equal(mite.life, 5000);
  g.fire(t, 1);
  assert.equal(mite.life, 0);
  assert.equal(g.gold, gold + 6);
  assert.deepEqual(g.enemies.slice(0, 3).map((e) => e.life), [1, 1, 1]);
});

test('Hawkeye picks the farthest living enemy and scales damage by straight-line distance', () => {
  const g = sandbox([[3, 4, 12]]);
  const t = g.plants.get(cell(3, 4));
  const near = target(g, 6, 8);
  const far = target(g, 17, 4);
  g.fire(t, 0);
  assert.equal(far.life, 100 - t.damage * (1 + 14 * t.perTile));
  assert.equal(near.life, 100);
  far.life = 0;
  g.fire(t, 1 / t.rate);
  assert.equal(near.life, 100 - t.damage * 1.5);
});

test('Flytrap keeps digestion progress through skill upgrades near Moonflower', () => {
  const g = sandbox([[3, 4, 11, 1], [2, 4, 8]]);
  const t = g.plants.get(cell(3, 4));
  target(g, 4, 4).key = 'a';
  g.fire(t, 0);
  g.fire(t, 1);
  assert.equal(t.cd, 5 - 1);
  g.pause();
  assert.ok(g.upgrade(t.id, 11));
  assert.equal(t.cd, (5 - 1) * (4 / 5));
});

test('Guard follows a killing shot with exactly one more shot at the new leader', () => {
  const g = sandbox([[3, 4, 1]]);
  const guard = g.plants.get(cell(3, 4));
  const back = target(g, 3, 5, 1),
    front = target(g, 5, 5, 1),
    middle = target(g, 4, 5, 1);
  front.left = 1;
  middle.left = 2;
  g.fire(guard, 0);
  assert.ok(front.life <= 0 && middle.life <= 0);
  assert.equal(back.life, 1);
  assert.equal(guard.cd, 1 / guard.rate);
});

test('upgraded Guard chains only consecutive kills, up to its follow-up limit', () => {
  const g = sandbox([[3, 4, 1, 4]]);
  const guard = g.plants.get(cell(3, 4));
  const pack = Array.from({ length: 5 }, () => target(g, 3, 5, 1));
  g.fire(guard, 0);
  assert.equal(pack.filter((e) => e.life <= 0).length, 4);
  const tank = target(g, 3, 6, 1000);
  const last = target(g, 4, 5, 1);
  g.fire(guard, 1);
  assert.equal(tank.life, 1000 - guard.damage);
  assert.equal(last.life, 1);
});

test('Bramble strikes once per tile around all eight sides, never while resting or outside', () => {
  const g = sandbox([[3, 4, 4]]);
  const [t] = g.plants.values();
  const e = target(g, 1, 3, 1000);
  e.speed = 1;
  e.path = [
    [1, 3], [2, 3], [3, 3], [4, 3], [4, 4], [4, 5], [3, 5], [2, 5], [2, 4], [1, 4], [0, 4],
  ].map(([x, y]) => cell(x, y));
  for (let i = 1; i <= 9; i++) {
    g.move(e, 0.6);
    assert.equal(e.life, 1000 - Math.min(8, i) * t.damage);
    g.fire(t, 2);
    g.move(e, 0.4);
    assert.equal(e.life, 1000 - Math.min(8, i) * t.damage);
  }
  assert.equal(t.record.targets, 1);
  assert.equal(t.record.damage, 8 * t.damage);
});

test('Barbs counts repeats separately for each enemy and Bramble, capped at four', () => {
  const g = sandbox([[3, 4, 4, 1], [3, 6, 4, 1]]);
  const [a, b] = g.plants.values();
  const foe = target(g, 3, 5, 2000);
  foe.resist[4] = 0.3;
  for (let n = 0; n < 6; n++) g.enterTile(foe, cell(3, 3));
  g.enterTile(target(g, 3, 5), cell(3, 5));
  assert.equal(b.record.damage, b.damage);
  const hits = 6 + a.barbs * (1 + 2 + 3 + 4 + 4);
  assert.ok(Math.abs(a.record.damage - (hits * 0.7 + 1) * a.damage) < 1e-8);
});

test('Frost splashes a group and the slow travels with enemies until it wears off', () => {
  const g = sandbox([[3, 9, 6]]);
  const frost = g.plants.get(cell(3, 9));
  const lone = target(g, 1, 10),
    center = target(g, 5, 10),
    edge = target(g, 6.5, 10),
    outside = target(g, 6.6, 10);
  const start = edge.x - x(edge.path[0]);
  edge.walked = start;
  edge.speed = 2;
  assert.equal(center.slow, 0);
  g.fire(frost, 0);
  assert.equal(lone.life, 100);
  assert.equal(outside.slow, 0);
  for (const e of [center, edge]) {
    assert.equal(e.life, 100 - frost.damage);
    assert.equal(e.slow, frost.slow);
  }
  g.pause();
  g.tick();
  assert.equal(edge.slowTime, 2.5);
  g.pause();
  g.move(edge, 1);
  assert.equal(edge.walked, start + 2 * (1 - frost.slow));
  assert.equal(edge.slowTime, 1.5);
  g.move(edge, 2);
  assert.equal(edge.walked, start + 5 * (1 - frost.slow) + 1);
  assert.equal(edge.slow, 0);
  assert.equal(edge.slowTime, 0);
});

test('Moonflower attacks and boosts allies against foes anywhere in its circle, without stacking', () => {
  const g = sandbox([[3, 4, 8], [4, 4, 8, 2], [8, 4, 2]]);
  const [weak, strong, focus] = g.plants.values();
  const inside = target(g, 6, 4, 500);
  const outside = target(g, 7, 6, 500);
  g.fire(weak, 0);
  assert.equal(inside.life, 500 - weak.damage);
  g.directHit(focus, inside, 100);
  assert.equal(inside.life, 500 - weak.damage - 140);
  assert.equal(weak.record.assisted, 0);
  assert.equal(strong.record.assisted, 40);
  g.directHit(focus, outside, 100);
  assert.equal(outside.life, 400);
});

test('pollen extends poison and chill only while in range and preserves their real-time strength', () => {
  const g = sandbox([[3, 4, 8]]);
  const e = target(g, 3, 6);
  Object.assign(e, { speed: 1, venom: 10, poisonTime: 2, slowTime: 2, slow: 0.5 });
  g.move(e, 1.5);
  assert.equal(e.poisonTime, 1);
  assert.equal(e.slowTime, 1);
  assert.equal(e.life, 82);
  assert.equal(e.walked, 0.75);
  assert.equal(g.flowerAt(e), undefined);
  g.move(e, 1.5);
  assert.equal(e.poisonTime, 0);
  assert.equal(e.slowTime, 0);
  assert.equal(e.life, 72);
  assert.equal(e.walked, 1.75);
});

test('a level 1 Moonflower can save a leak over an equal-cost Focus on a shared lane', () => {
  function defend(form) {
    const g = new Run(3, undefined, difficulties.find((d) => d.name === 'Expert'));
    g.waveIndex = 15;
    for (const wave of g.map.waves.slice(0, g.waveIndex)) g.gold += wave.budget;
    for (const [col, type, level] of [[6, 2, 4], [5, 3, 4], [3, 6, 3], [4, form, 1]]) {
      const id = cell(col, 4);
      assert.ok(g.plant(id));
      for (let i = 0; i < level; i++) assert.ok(g.upgrade(id, type));
    }
    assert.ok(g.start());
    finish(g);
    return g;
  }
  const support = defend(8);
  const attack = defend(2);
  assert.equal(support.gold, attack.gold);
  assert.equal(support.hp, 100);
  assert.ok(attack.hp < support.hp);
});

test('Frost takes the strongest slow without stacking', () => {
  const g = sandbox([[3, 5, 6], [4, 5, 6, 2]]);
  const e = target(g, 3, 6);
  e.resist = { 6: 0.4 };
  const weak = g.plants.get(cell(3, 5)),
    strong = g.plants.get(cell(4, 5));
  g.fire(strong, 0);
  e.slowTime -= 1;
  g.fire(weak, 0);
  assert.ok(Math.abs(e.life - (100 - (strong.damage + weak.damage) * 0.6)) < 1e-9);
  assert.equal(e.slow, strong.slow * 0.6);
  assert.equal(e.slowTime, strong.duration - 1);
  g.fire(strong, 2);
  assert.equal(e.slowTime, strong.duration);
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

test('Bloom can carry a chain beyond its reach, but only a nearby death starts one', () => {
  const g = sandbox([[3, 4, 7]]);
  const first = target(g, 5, 4, 1),
    second = target(g, 6, 4, 1),
    third = target(g, 7, 4),
    distant = target(g, 8, 4, 1);
  g.strike(distant, 1, 1);
  assert.equal(third.life, 100);
  g.strike(first, 1, 1);
  assert.ok(second.life <= 0);
  assert.equal(third.life, 100 - stats(7).burst);
});

test('Focus reaches across bends, ramps on a lock and starts over on a new target', () => {
  const g = sandbox([[3, 4, 2]]);
  const focus = g.plants.get(cell(3, 4));
  const a = target(g, 7.5, 4, 300),
    b = target(g, 4, 5),
    c = target(g, 8, 4, 500);
  g.fire(focus, 0);
  assert.equal(focus.lock, a);
  const life = a.life;
  g.fire(focus, 3);
  assert.equal(life - a.life, focus.damage * 5);
  g.upgrade(focus.id, 2);
  assert.equal(focus.range, 5);
  g.fire(focus, 1);
  assert.equal(focus.lock, a);
  a.x = 9;
  g.fire(focus, 1);
  assert.equal(focus.lock, c);
  assert.equal(c.life, 500 - focus.damage);
  assert.equal(b.life, 100);
  assert.equal(stats(2, 4).range, 6.5);
});

test('Mortar marks a group and only hits enemies still in the blast when it lands', () => {
  const g = sandbox([[5, 9, 3]]);
  const mortar = g.plants.get(cell(5, 9));
  const fast = target(g, 4, 10),
    slow = target(g, 4, 10);
  fast.walked = slow.walked = fast.x - x(fast.path[0]);
  fast.speed = slow.speed = 2.36;
  slow.slow = stats(6).slow;
  slow.slowTime = stats(6).duration;
  g.fire(mortar, 0);
  for (let i = 0; i < 19; i++) g.tick();
  assert.equal(g.shells[0].x, 4);
  assert.equal(slow.life, 100);
  g.tick();
  assert.equal(g.shells.length, 0);
  assert.equal(fast.life, 100);
  assert.equal(slow.life, 100 - mortar.damage);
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
  g.move(a, 1);
  assert.equal(a.life, 100 - t.damage - t.dot * 0.5);
});

test('Venom deals the remaining poison once on a repeat hit and renews it', () => {
  const g = sandbox([[3, 9, 5]]);
  const t = g.plants.get(cell(3, 9));
  const a = target(g, 2, 10);
  a.walked = a.x - x(a.path[0]);
  a.resist = { 5: 0.5 };
  g.fire(t, 0);
  g.move(a, 1);
  g.fire(t, 1);
  assert.equal(a.life, 100 - (2 * t.damage + t.dot * t.duration) * 0.5);
  assert.equal(a.poisonTime, t.duration);
});

test('four upgrades after specialization, with no switch or fifth upgrade', () => {
  for (let kind = 1; kind < towers.length; kind++) {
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
    [12, 4, 2],
    [14, 4, 3],
    [16, 4],
    [10, 5],
  ],
  [
    // Wrap the first bend around Bramble, then hold the long stretch with Focus.
    [15, 2, 4],
    [8, 3, 2],
    [6, 4, 2],
    [9, 2, 2],
    [5, 7, 2],
  ],
  [
    [14, 3],
    [15, 3, 2],
    [13, 3, 6],
    [16, 3, 3],
    [17, 3, 2],
  ],
  [
    [6, 4],
    [5, 4, 2],
    [4, 4, 8],
    [3, 4, 2],
    [2, 4],
  ],
  [
    [0, 5, 0],
    [1, 5, 0],
    [1, 7],
    [1, 8, 2],
    [1, 6, 6],
    [1, 9, 3],
    [2, 7, 2],
  ],
  [
    [13, 5],
    [14, 5, 2],
    [15, 5, 6],
    [16, 5, 3],
    [16, 7, 2],
  ],
  [[2, 1, 1], [4, 1, 2], [1, 1, 6], [1, 2, 3], [3, 1, 2]],
  [[12, 5, 1], [10, 5, 2], [14, 5, 6], [15, 5, 3], [12, 4, 2]],
  [[2, 6, 1], [3, 6, 2], [1, 6, 6], [2, 5, 3], [4, 6, 2]],
  [[14, 8, 1], [12, 8, 2], [15, 8, 6], [16, 8, 3], [13, 7, 2]],
  [[8, 9, 1], [9, 7, 2], [10, 9, 6], [9, 9, 3], [9, 8, 2]],
  [[4, 5, 10], [5, 5, 6], [3, 5, 2], [6, 5, 2], [2, 6, 2]],
  [[11, 1, 1], [10, 3, 2], [12, 2, 6], [11, 2, 3], [11, 0, 2]],
  [[12, 2, 1], [13, 1, 2], [14, 2, 6], [13, 2, 3], [11, 4, 2]],
  [[5, 8, 1], [6, 9, 2], [6, 10, 6], [4, 8, 3], [3, 7, 2]],
  [[2, 2, 1], [5, 3, 2], [4, 4, 6], [2, 4, 3], [5, 4, 2]],
  [[6, 2, 1], [5, 1, 6], [7, 3, 2], [5, 0, 3], [4, 2, 2]],
  [[14, 9, 1], [13, 9, 2], [16, 9, 6], [15, 9, 3], [14, 10, 2]],
  [[14, 9, 1], [13, 9, 2], [13, 8, 2], [13, 10, 6], [15, 8, 1]],
  [[3, 7, 1], [5, 7, 2], [4, 7, 6], [1, 7, 3], [2, 8, 2]],
  [[14, 7, 1], [12, 7, 2], [15, 7, 6], [13, 7, 3], [14, 6, 2]],
  [[1, 4, 1], [3, 4, 2], [2, 4, 6], [0, 3, 3], [5, 5, 2]],
  [[9, 1, 1], [8, 1, 6], [7, 0, 3], [11, 2, 2], [10, 2, 2]],
  [[11, 0, 1], [12, 0, 2], [12, 1, 6], [11, 3, 3], [14, 3, 2]],
  [[4, 9, 1], [5, 7, 2], [3, 8, 6], [4, 10, 3], [3, 7, 2]],
  [[1, 0, 1], [4, 0, 2], [2, 2, 1], [1, 1, 6], [4, 4, 2]],
  [[15, 2, 1], [14, 1, 6], [14, 3, 3], [13, 3, 2], [12, 3, 2]],
  [[0, 9, 1], [3, 8, 2], [1, 9, 6], [1, 8, 3], [3, 7, 2]],
  [[10, 3, 1], [12, 3, 2], [11, 3, 6], [14, 3, 3], [13, 3, 2]],
  [[8, 0, 1], [10, 0, 6], [10, 1, 3], [3, 1, 2], [6, 3, 2]],
];
assert.equal(solutions.length, maps.length);

function clearMap(m, plan, difficulty, modeId = 'basic') {
  const g = new Run(m, undefined, difficulty, modeId);
  let next = 0;
  for (let i = 0; i < 20; i++) {
    if (g.garden?.choices.length) assert.ok(g.garden.choose(g.garden.choices[0].id));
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
    if (difficulty === normal && modeId === 'basic') assert.equal(g.hp, 100, 'leak on wave ' + (i + 1));
  }
  assert.equal(g.phase, 'won');
  return g;
}

for (const { id, name } of require('../src/campaign-modes.js').modes)
  for (const [m, plan] of solutions.entries())
    for (const difficulty of difficulties)
      test(name + ' · ' + maps[m].name + ' can be cleared on ' + difficulty.name, () => {
        clearMap(m, plan, difficulty, id);
      });

test('Split Root also supports a Frost and Mortar defense without Bramble or Focus', () => {
  const plan = [
    [14, 3, 1],
    [15, 3, 3],
    [13, 3, 6],
    [16, 3, 7, 2],
    [17, 3, 5],
  ];
  const expert = difficulties.find((mode) => mode.name === 'Expert');
  const g = clearMap(2, plan, expert);
  assert.equal(g.hp, 100);
});
