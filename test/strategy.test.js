const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Run, Garden, cell, edgeTile, stats, towers, branches, maps, step, difficultyNamed } = require('../src/game.js');

test('an unpaid wall stays separate, builds in order and survives undo and a wave', () => {
  const g = new Run();
  const p = g.planner,
    paths = g.paths;
  p.open('draw');
  p.draw(cell(4, 9), true);
  p.draw(cell(12, 9), false);
  assert.equal(p.cost, 90);
  assert.equal(g.history.length, 1);
  assert.equal(g.gold, 50);
  assert.notDeepEqual(p.paths, paths);
  assert.deepEqual(g.paths, paths);
  assert.equal(g.plants.size, 0);
  assert.match(p.draw(edgeTile(g.map.gate), true), /path/);
  const draft = p.paths;
  p.build();
  assert.equal(g.gold, 0);
  assert.equal(p.cells.size, 4);
  assert.ok(g.plants.has(cell(4, 9)));
  assert.deepEqual(p.paths, draft);
  assert.ok(g.undo());
  assert.equal(p.cost, 90);
  assert.equal(g.gold, 50);
  p.draw(cell(8, 9), true);
  p.draw(cell(12, 9), false);
  assert.equal(p.cost, 40);
  g.undo();
  p.clear();
  assert.equal(p.cost, 0);
  g.undo();
  assert.ok(g.plant(cell(10, 4)));
  g.upgrade(cell(10, 4), 1);
  g.start();
  assert.equal(p.mode, '');
  p.build();
  assert.equal(g.plants.size, 1);
  while (g.phase === 'fight') g.tick();
  assert.equal(p.cost, 90);
  g.toggleAutoStart();
  p.open('draw');
  assert.equal(g.advanceCountdown(10), false);
  p.open('');
  assert.ok(g.plant(cell(11, 9)));
  assert.equal(p.cost, 80);
  assert.ok(g.undo());
  assert.equal(p.cost, 90);
});

test('a later real purchase can invalidate a blueprint without blocking play or spending twice', () => {
  const g = new Run(),
    p = g.planner;
  p.open('draw');
  p.draw(cell(0, 8), true);
  p.draw(cell(0, 10), true);
  p.open('');
  assert.ok(g.plant(cell(1, 9)));
  assert.equal(p.paths, null);
  p.open('draw');
  p.build();
  assert.equal(g.gold, 40);
  p.draw(cell(0, 8), true);
  p.build();
  assert.equal(g.gold, 30);
  assert.equal(p.cost, 0);
});

test('heat uses prospective routes, only legal cells and each available form', () => {
  const g = new Run(5),
    p = g.planner;
  const paths = g.paths;
  const id = cell(14, 6);
  assert.ok(g.plant(id));
  p.open('heat');
  for (const type of g.forms) {
    const heat = p.heatmap();
    assert.equal(heat.t.type, type);
    assert.ok(heat.entries.has(id));
    for (const entrance of g.map.entrances) assert.ok(!heat.entries.has(edgeTile(entrance)));
    for (const [at, info] of heat.entries) {
      assert.ok(Number.isFinite(info.score));
      assert.ok(info.label.length);
      assert.deepEqual(info.paths, at === id ? g.paths : g.previews.get(at));
    }
    p.cycle(1);
  }
  assert.equal(p.type, 1);
  assert.equal(g.gold, 40);
  g.undo();
  assert.deepEqual(g.paths, paths);
  assert.equal(g.plants.size, 0);
});

test('coverage distinguishes a continuous lock from two passes and shows a Frost trail', () => {
  const g = new Run();
  const id = cell(5, 5);
  g.paths = [[5, 6, 7, 8, 9, 10, 9, 8, 7, 6, 5].map((c) => cell(c, 5))];
  const focus = g.planner.preview(id, { type: 2, ...stats(2) });
  assert.equal(focus.score, 4.5 / g.wave.roster[0].speed);
  const frost = g.planner.preview(id, { type: 6, ...stats(6) });
  assert.ok(frost.extra.includes(cell(8, 5)));
  assert.ok(!frost.extra.includes(cell(10, 5)));
});

function grown(type, branch = 2) {
  const g = new Run(5),
    id = cell(3, 4);
  g.gold = 500;
  assert.ok(g.plant(id));
  assert.ok(g.upgrade(id, type));
  assert.ok(g.upgrade(id, type, branch));
  return [g, g.plants.get(id)];
}

test('every path is permanent, costs the same, and applies its own stats through level five', () => {
  for (const { id, cost } of towers.slice(1)) {
    assert.equal(branches[id].length, 2);
    for (const branch of [1, 2]) {
      const [g, t] = grown(id, branch);
      assert.equal(t.spent, 30 + cost);
      assert.equal(g.upgrade(t.id, id, 3 - branch), false);
      for (let level = 1; level <= 4; level++) {
        if (level > 1) assert.ok(g.upgrade(t.id, id));
        assert.equal(t.branch, branch);
        assert.notDeepEqual(stats(id, level, 1), stats(id, level, 2));
        for (const [k, v] of Object.entries(stats(id, level, branch))) assert.equal(t[k], v);
      }
      assert.equal(g.upgrade(t.id, id), false);
      assert.ok(g.sell(t.id));
      assert.equal(g.gold, 500);
      g.undo();
      assert.equal(g.plants.get(t.id).branch, branch);
    }
  }
});

test('Halo extends the attack and pollen circle on live upgrades', () => {
  const [g, t] = grown(8);
  g.start();
  const foe = enemy(g, 'a', 7);
  assert.equal(g.flowerAt(foe), undefined);
  g.fire(t, step);
  assert.equal(foe.life, 1000);
  assert.ok(g.upgrade(t.id, 8));
  assert.equal(g.flowerAt(foe), t);
  g.fire(t, step);
  assert.equal(foe.life, 1000 - t.damage);
  assert.equal(t.pollen, stats(8).pollen);
});

test('support estimates use shared lanes even for distant allies and exclude existing pollen', () => {
  const g = new Run(5);
  g.gold = 300;
  const id = cell(3, 4), other = cell(7, 5);
  g.plant(other);
  g.upgrade(other, 2);
  const paths = [[cell(4, 4), cell(5, 4), cell(6, 4), cell(7, 4)]];
  g.paths = paths;
  const preview = (type) => g.planner.preview(id, { type, ...stats(type) });
  assert.match(preview(8).label, /3 new pollen tiles · 1 attacker covers/);
  assert.deepEqual(preview(4).marks, [cell(4, 4)]);
  const flower = cell(4, 5);
  g.plant(flower);
  g.upgrade(flower, 8);
  g.paths = paths;
  assert.match(preview(8).label, /0 new pollen tiles/);
});

function enemy(g, key, col = 4) {
  const spec = g.map.waves.flatMap((w) => w.wave).find((e) => e.key === key);
  g.spawn(spec);
  return Object.assign(g.enemies.at(-1), { x: col, y: 4, hp: 1000, life: 1000 });
}

test('Memory carries a charge between enemies but drops it after the grace period', () => {
  const [g, t] = grown(2);
  g.start();
  t.lock = enemy(g, 'a', 14);
  t.charge = 1;
  g.fire(t, step);
  assert.equal(t.charge, 1);
  const next = enemy(g, 'a');
  g.fire(t, step);
  assert.equal(t.lock, next);
  assert.equal(t.charge, 1);
  next.life = 0;
  for (let i = 0; i < 35; i++) g.fire(t, step);
  assert.equal(t.charge, 0);
});

test('Snare chills without displacing stronger Frost', () => {
  const [g, t] = grown(4);
  g.start();
  const e = enemy(g, 'a');
  g.enterTile(e, cell(4, 4));
  assert.equal(e.slow, t.snare);
  assert.equal(e.slowTime, 1);
  e.slow = 0.5;
  e.slowTime = 2;
  g.enterTile(e, cell(4, 5));
  assert.equal(e.slow, 0.5);
  assert.equal(e.slowTime, 2);
});

test('Barrage lands early and Spores passes poison once', () => {
  const [h, mortar] = grown(3);
  h.start();
  enemy(h, 'a');
  h.fire(mortar, step);
  assert.equal(h.shells[0].delay, 0.35);
  const [v, venom] = grown(5, 1);
  v.start();
  const host = enemy(v, 'a'),
    other = enemy(v, 'a', 5);
  host.life = 1;
  v.fire(venom, step);
  assert.equal(other.poisonTime, venom.duration);
  assert.equal(other.venom, venom.dot);
});

test('runner sprints then stops once, Ironhorn sheds resistance once, summons keep route and budget', () => {
  const g = new Run(3);
  g.start();
  const runner = enemy(g, 'r');
  for (let i = 0; i < 51; i++) g.move(runner, step);
  assert.ok(runner.dash > 0);
  while (runner.dash > 0) g.move(runner, step);
  const stopped = runner.walked;
  for (let i = 0; i < 10; i++) g.move(runner, step);
  assert.equal(runner.walked, stopped);
  for (let i = 0; i < 20; i++) g.move(runner, step);
  assert.ok(runner.walked > stopped && runner.dash <= 0);
  const iron = enemy(g, 'b');
  assert.ok(iron.resist[3]);
  const speed = iron.speed;
  g.strike(iron, 500, 1);
  g.strike(iron, 5, 1);
  assert.deepEqual(iron.resist, {});
  assert.equal(iron.speed, speed * 1.3);
  const boss = enemy(g, 'k');
  g.move(boss, step);
  const gold = g.gold;
  g.strike(boss, 500, 1);
  g.strike(boss, 5, 1);
  assert.equal(g.enemies.length, 7);
  for (const child of g.enemies.slice(3)) {
    assert.equal(child.walked, boss.walked);
    assert.deepEqual(child.path, boss.path);
    assert.equal(child.key, 'a');
    g.strike(child, 1000, 0);
  }
  assert.equal(g.gold, gold);
});

// Normal solutions in purchase order. Each group is one wave. A0 is the
// top left tile. + upgrades the named tile to its next level.
const mazes = [
  [
    { N7: 2, G6: 2, D5: 3, P4: 1 },
    [
      'N7 +N7 J7',
      '+N7',
      'G6 K8 M4',
      '+G6',
      '+G6 D5',
      '+D5 R2',
      '+D5 P4 O2',
      '+P4 L3',
      '+P4 M7 R3',
      'B8 D10 I10 H8 E8',
      'J10 P5 C10 O1',
      'G9 F9 Q0 K5 B7',
      'D7 N8 N5 Q5',
      'P6 P7 M10 P0 O3',
      'L9 O8 Q2 H3 L6 J3',
      'K2 M1 I3 H4 H5',
      'E4 O0 F4 I1 J0 R7',
      'Q9 D4 F6 B6 F1',
      'B5 E1 B4 C0 A0 B1',
      'C2 D6 C9 G2 B9',
    ],
  ],
  [
    { D4: 2, J4: 2, D5: 3, I8: 1 },
    [
      'D4 +D4 H5',
      '+D4',
      'J4 F6 P2',
      '+J4',
      '+J4 D5',
      '+D5 C9',
      '+D5 I8 B9',
      '+I8 H3',
      '+I8 H7 F9',
      'H2 N4 K2 C7 F10',
      'H9 N5 N0 E10',
      'A8 E8 N3 N6 G5',
      'K6 K7 I1 H0',
      'K3 K1 B6 I9 M9',
      'J3 J6 H1 M3 L1 E2',
      'D1 B4 F8 I0 B3',
      'P8 N8 O10 B1 A3 C4',
      'C1 C3 F0 G0 Q4',
      'Q5 Q8 Q6 Q9 R5 O7',
      'P1 O5 O6 Q1 R6',
    ],
  ],
  [
    { I3: 2, K4: 2, O3: 3, N3: 6 },
    [
      'I3 +I3 B8',
      '+I3',
      'K4 C7 K2',
      '+K4',
      '+K4 O3',
      '+O3 K3',
      '+O3 N3 E0',
      '+N3 D1',
      '+N3 O5 P5',
      'D2 I4 Q3 K7 R5',
      'Q4 N2 C3 C4',
      'B5 M3 B7 P1 G4',
      'L1 E7 N0 A3',
      'L6 D4 B1 J7 M6',
      'Q5 B9 L7 G3 B0 D3',
      'A1 A10 H8 A0 O8',
      'I8 L10 H1 Q9 N7 I9',
      'G2 I5 G1 F2 K9',
      'F9 E9 D6 N10 D9 N1',
      'Q8 F6 I1 Q2 E6',
    ],
  ],
  [
    { D3: 2, E3: 2, D7: 3, C8: 6 },
    [
      'D3 +D3 C2',
      '+D3',
      'E3 B1 A4',
      '+E3',
      '+E3 D7',
      '+D7 K0',
      '+D7 C8 L1',
      '+C8 B3',
      '+C8 I3 G6',
      'N5 F3 G2 B8 D0',
      'E1 G1 B5 C3',
      'B4 D5 G5 A6 M2',
      'H9 I5 B6 K8',
      'I9 N1 O1 P1 A10',
      'I0 I7 H7 F10 F8 C9',
      'O9 Q8 K10 H8 L10',
      'Q7 R10 Q9 Q6 P5 J8',
      'M5 L6 K5 N8 O8',
      'K6 M3 K4 Q1 M10 P4',
      'P3 Q10 K1 R4 J0',
    ],
  ],
  [
    { F7: 2, D6: 2, G8: 3, E8: 6 },
    [
      'F7 +F7 A3',
      '+F7',
      'D6 B2 C7',
      '+D6',
      '+D6 G8',
      '+G8 C2',
      '+G8 E8 D2',
      '+E8 E3',
      '+E8 F4 D9',
      'F10 H9 L10 K9 J7',
      'I9 H8 A9 B8',
      'C5 C4 E4 H6 H5',
      'H4 F3 Q2 B10',
      'H1 K7 K3 L3 M3',
      'P2 B1 P3 I1 G1 F2',
      'J1 K1 D0 O3 A10',
      'J6 M4 R1 L4 M5 L6',
      'K6 P5 N9 O8 M6',
      'Q7 Q5 P9 R7 Q9 M7',
      'N0 R0 M8 Q0 B5',
    ],
  ],
  [
    { O6: 2, K4: 2, P7: 3, O7: 6 },
    [
      'O6 +O6 P7',
      '+O6',
      'K4 R7 Q9',
      '+K4',
      '+K4 O7',
      '+P7 Q5',
      '+P7 +O7',
      '+O7 Q4',
      'K10 K9 J1 G0',
      'H1 I3 H3 K3 M2',
      'N6 L1 F2 G1',
      'G5 I6 J6 H8 G8',
      'I4 F8 E7 E6',
      'E4 D7 D4 C5 E8',
      'L0 B7 C7 B5 A9 B9',
      'A3 B3 C9 D0 D3',
      'F1 R4 P6 M4 O3 Q1',
      'Q2 O10 M0 M9 N8',
      'H9 G9 E2 E9 O1 B2',
      'D2 C0 B1 B0 A0',
    ],
  ],
];
function buildOrder(g, forms, order, upgrade = true) {
  for (const token of order.split(' ')) {
    const name = token.replace('+', '');
    const id = cell(name.charCodeAt(0) - 65, Number(name.slice(1)));
    if (!upgrade && token.startsWith('+') && g.plants.get(id).type) continue;
    assert.ok(token.startsWith('+') ? g.upgrade(id, forms[name]) : g.plant(id), token);
  }
}

for (const [m, [forms, orders]] of mazes.entries()) {
  test(maps[m].name + ' clears Normal with 64 Buds and four level 2 forms', () => {
    // These builds have no poison. Health gained during movement belongs to
    // regenerating snails, and projections carry no real health or kill credit.
    class TrackedRun extends Run {
      move(e, dt) {
        const before = e.life;
        super.move(e, dt);
        if (e.life > before) health += e.life - before;
      }
    }
    let health;
    const g = new TrackedRun(m, (kind, e) => {
      if (kind === 'kill') health += e.hp;
    });
    for (const order of orders) {
      health = 0;
      const { wave } = g.wave;
      buildOrder(g, forms, order);
      assert.ok(g.start());
      while (g.phase === 'fight') g.tick();
      assert.equal(g.hp, 100, 'wave ' + (g.waveIndex + 1));
      const { last } = g.statistics;
      const summoned = last.reduce((n, r) => n + r.kills, 0) - wave.length;
      const boss = wave.find((e) => e.boss);
      assert.ok(
        summoned === 0 || (boss?.key === 'k' && summoned === 4) || (boss?.key === 'F' && summoned === 24)
      );
      assert.equal(Math.round(last.reduce((n, r) => n + r.damage, 0)), Math.round(health));
    }
    assert.equal(g.phase, 'won');
    assert.equal(g.statistics.wave, 20);
    assert.equal(g.statistics.last.length, 68);
    const plants = [...g.plants.values()];
    assert.equal(plants.filter((t) => t.type === 0).length, 64);
    assert.equal(plants.filter((t) => t.type && t.level === 1).length, 4);
  });
}

test('each mutation prevents a comparable share of lost lives across the six campaign mazes', (t) => {
  // Use Expert with level 1 towers so these solved layouts still leak.
  // Reset lives each wave so every card faces all 120 waves, including bosses.
  function lostLives(card) {
    let lost = 0;
    for (const [m, [forms, orders]] of mazes.entries()) {
      const g = new Run(m, undefined, difficultyNamed('Expert'), 'mutation');
      if (card) g.garden.picks = [card];
      for (const order of orders) {
        g.garden.choices = [];
        g.hp = 1000;
        buildOrder(g, forms, order, false);
        assert.ok(g.start());
        while (g.active) g.tick();
        lost += 1000 - g.hp;
      }
    }
    return lost;
  }
  const baseline = lostLives();
  const saved = Garden.cards.map((card) => {
    const share = 1 - lostLives(card) / baseline;
    t.diagnostic(card.title + ' saved ' + Math.round(100 * share) + '% of lost lives');
    return share;
  });
  assert.ok(Math.min(...saved) >= 0.25);
  assert.ok(Math.max(...saved) - Math.min(...saved) <= 0.15);
});
