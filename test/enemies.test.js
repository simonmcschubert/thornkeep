const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Run, step, maps, cell, species, bosses } = require('../src/game.js');
const { Setup } = require('../src/custom.js');

test('each block of ten maps faces every boss family once at its own level', () => {
  const ordinary = Object.keys(species).filter((key) => !species[key].boss);
  assert.equal(ordinary.length, 10);
  assert.equal(bosses.length, 10);
  assert.deepEqual(new Set(bosses.map((key) => species[key].family)), new Set(ordinary));
  assert.equal(maps.length, 30);
  assert.equal(new Set(maps.map((m) => m.name)).size, 30);
  assert.equal(new Set(maps.map((m) => m.boss.name)).size, 30);
  assert.equal(new Set(maps.map((m) => m.boss.sprite)).size, 30);
  for (let first = 0; first < 30; first += 10) {
    const keys = maps.slice(first, first + 10).map((m) => m.boss.key);
    assert.deepEqual(new Set(keys), new Set(bosses));
  }
  const seen = new Set();
  for (const [i, map] of maps.entries()) {
    for (const [j, { roster, wave }] of map.waves.entries()) {
      const encounters = roster.filter((p) => p.boss);
      assert.equal(encounters.length, j === 19 ? 1 : 0);
      if (j === 19) {
        const [pack] = encounters;
        assert.equal(pack.bossLevel, 1 + Math.floor(i / 10));
        assert.equal(pack.name, map.boss.name);
        assert.equal(pack.size, map.boss.segments ?? (pack.key === 'A' ? 6 : 1));
        assert.ok(map.waves[j].title.includes(pack.name));
        for (const unit of wave.filter((e) => e.boss)) {
          assert.equal(unit.sprite, pack.sprite);
          assert.equal(unit.hp, pack.hp);
          if (pack.bossLevel > 1)
            assert.equal(unit.hp, Math.round(unit.baseHp * (pack.bossLevel === 2 ? 115 : 130) / 100));
        }
      }
      for (const p of roster) if (!p.boss) seen.add(p.key);
      assert.ok(wave.every((e, n) => !n || wave[n - 1].time <= e.time));
    }
  }
  assert.deepEqual(seen, new Set(ordinary));
});

function spawn(g, key) {
  return g.spawn({ ...species[key], key, door: 0, hp: 1000, bounty: 0, resist: {} });
}
function move(g, e, ticks) {
  for (let i = 0; i < ticks; i++) g.move(e, step);
}
function near(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-7, actual + ' vs ' + expected);
}

test('campaign pressure waves leave lighter waves between attacks and use distinct pairings', () => {
  const pairings = new Set();
  for (const map of maps) {
    const hp = map.waves.map(({ wave }) => wave.reduce((sum, e) => sum + e.hp, 0));
    assert.ok(hp[12] > hp[13] && hp[13] < hp[15] && hp[17] < hp[18], map.name);
    const { roster } = map.waves[18];
    assert.equal(roster.length, 2);
    pairings.add(roster.map((p) => p.key).join(''));
  }
  assert.ok(pairings.size >= 7);
  const [armor, runners] = maps[0].waves[18].roster;
  assert.equal(armor.entry, runners.entry);
  assert.ok(armor.time < runners.time && armor.speed < runners.speed);
  const [left, right] = maps.at(-1).waves[18].roster;
  assert.notEqual(left.entry, right.entry);
});

test('only destroying the whole Ember chain celebrates a boss defeat, once per wave', () => {
  const events = [];
  const g = new Run(0, (kind) => events.push(kind));
  g.waveIndex = 19;
  g.start();
  const segments = g.wave.wave.map((s) => g.spawn(s));
  for (const e of segments.slice(1)) g.strike(e, e.hp, 1);
  assert.ok(!events.includes('defeat'));
  g.strike(segments[0], segments[0].hp, 1);
  assert.equal(events.filter((k) => k === 'kill').length, 6);
  assert.equal(events.filter((k) => k === 'defeat').length, 1);
});

test('Balanced keeps all ten regulars even with bosses every fifth wave, and retries repeat the rotation', () => {
  const draft = new Setup();
  draft.set('seed', 9);
  draft.set('waves', 50);
  draft.set('boss', 'Every 5');
  const map = draft.build();
  const first = map.waves.slice(0, 20).flatMap((w) => w.roster.filter((p) => !p.boss));
  assert.equal(new Set(first.map((p) => p.key)).size, 10);
  const keys = map.waves.flatMap((w) => w.roster.filter((p) => p.boss).map((p) => p.key));
  assert.deepEqual(keys, ['k', ...bosses.slice(0, -1)]);
  assert.deepEqual(draft.build().waves, map.waves);
});

for (const level of [2, 3]) {
  test('level ' + level + ' bosses use their upgraded abilities in combat', () => {
    const draft = new Setup();
    draft.set('seed', 0);
    draft.set('waves', 200);
    draft.set('boss', 'Every 5');
    const map = draft.build();
    function encounter(key) {
      const g = new Run(map);
      g.waveIndex = ((level - 1) * 10 + bosses.indexOf(key)) * 5 + 4;
      g.start();
      const e = g.spawn(g.wave.wave[0]);
      assert.equal(e.key, key);
      assert.equal(e.bossLevel, level);
      return [g, e];
    }

    const [chain] = encounter('A');
    assert.equal(chain.wave.wave.length, level === 2 ? 7 : 8);

    const [pack, wolf] = encounter('R');
    wolf.dash = 1;
    pack.move(wolf, step);
    near(wolf.walked, wolf.speed * step * (level === 2 ? 1.55 : 1.7));

    const [hive, queen] = encounter('F');
    queen.traveled = queen.left;
    hive.move(queen, step);
    const flies = hive.enemies.slice(1);
    assert.equal(flies.length, level === 2 ? 30 : 36);
    assert.equal(new Set(flies.map((e) => e.speed)).size, flies.length);
    assert.ok(flies.every((e) => e.bounty === 0 && e.hp === Math.round((queen.baseHp / 23) * 0.12)));

    const [herd] = encounter('S');
    const runner = spawn(herd, 'r');
    herd.strike(runner, 100, 0);
    near(runner.life, level === 2 ? 960 : 970);

    const [web, spider] = encounter('W');
    web.move(spider, step);
    const mite = spawn(web, 'a');
    web.move(mite, step);
    near(mite.walked, mite.speed * step * (level === 2 ? 1.6 : 1.75));

    const [grove, elder] = encounter('N');
    grove.strike(elder, elder.hp / 2, 0);
    move(grove, elder, 30);
    near(elder.life / elder.hp, level === 2 ? 0.56 : 0.58);

    for (const key of ['T', 'V', 'C']) {
      const [g, e] = encounter(key);
      e.path = [cell(0, 0), ...Array.from({ length: 7 }, (_, y) => cell(1, y))];
      if (key === 'C') {
        assert.equal(e.plates, level === 2 ? 4 : 5);
        g.strike(e, 10, 0);
      }
      while (e.walked < 1) g.move(e, step);
      if (key === 'C') assert.equal(e.plates, level === 2 ? 4 : 5);
      if (key === 'V') assert.equal(g.enemies.filter((o) => o.decoy).length, level === 2 ? 3 : 4);
      if (key === 'T') {
        const before = e.walked;
        g.move(e, step);
        near(e.walked - before, e.speed * step * (level === 2 ? 4.5 : 5));
      }
    }

    const [brood, beetle] = encounter('k');
    brood.strike(beetle, beetle.hp * 0.31, 0);
    assert.equal(brood.enemies.length - 1, level === 2 ? 6 : 8);
    assert.ok(brood.enemies.slice(1).every((e) => e.key === 'a' && !e.bounty));
  });
}

test('24 low-health glowflies enter together, spread out and cost one health each', () => {
  const g = new Run();
  g.waveIndex = 10;
  g.start();
  while (!g.spawned) g.tick();
  assert.equal(g.spawned, 24);
  assert.equal(new Set(g.enemies.map((e) => e.speed)).size, 24);
  assert.ok(g.enemies.every((e) => e.key === 'f' && e.hp === 20 && e.age === step));
  const gold = g.gold,
    budget = g.wave.budget;
  while (g.phase === 'fight') g.tick();
  assert.equal(g.hp, 76);
  assert.equal(g.gold, gold + budget);
});

test('Hive Queen checks health once at the midpoint and hatches a single bounty-free swarm', () => {
  for (const health of [500, 501]) {
    const g = new Run(1);
    g.start();
    const queen = spawn(g, 'F');
    queen.life = health;
    while (queen.traveled + step * queen.speed < queen.left - step * queen.speed) g.move(queen, step);
    assert.equal(g.enemies.length, 1);
    move(g, queen, 2);
    assert.ok(queen.hatched);
    assert.equal(g.enemies.length, health === 500 ? 1 : 25);
    for (const e of g.enemies.slice(1)) {
      assert.equal(e.key, 'f');
      assert.equal(e.bounty, 0);
      assert.equal(e.path, queen.path);
      near(queen.walked - e.walked, queen.speed * step);
    }
  }
});

test('Mossback waits three seconds after the last poison tick and heals gradually until hit', () => {
  const g = new Run();
  g.start();
  const e = spawn(g, 'n');
  g.strike(e, 100, 1);
  move(g, e, 90);
  near(e.life, 900);
  move(g, e, 1);
  near(e.life, 900 + 10 * step);
  move(g, e, 29);
  near(e.life, 910);
  e.venom = 30;
  e.poisonTime = 1;
  move(g, e, 30);
  near(e.life, 880);
  move(g, e, 90);
  near(e.life, 880);
  move(g, e, 30);
  near(e.life, 890);
  g.strike(e, 1, 0);
  move(g, e, 30);
  near(e.life, 889);
});

test('Grove elder roots only once for exactly 90 ticks and heals through hits only then', () => {
  const g = new Run();
  g.start();
  const elder = spawn(g, 'N');
  g.strike(elder, 500, 0);
  for (let i = 0; i < 90; i++) {
    g.strike(elder, 1, 0);
    g.move(elder, step);
    near(elder.life, 500 + (i + 1) / 3);
  }
  assert.equal(elder.walked, 0);
  g.strike(elder, 40, 0);
  move(g, elder, 90);
  near(elder.life, 490);
  near(elder.walked, 2.7);
  move(g, elder, 30);
  near(elder.life, 500);
});

test('Crown eater sheds armor with four mites at 70%, then ramps to 3.5× below 30%', () => {
  const g = new Run();
  g.start();
  const e = spawn(g, 'k');
  e.resist = { 3: 0.45 };
  g.strike(e, 300, 0);
  assert.deepEqual(e.resist, {});
  assert.equal(g.enemies.length, 5);
  move(g, e, 30);
  near(e.walked, e.speed);
  g.strike(e, 400, 0);
  move(g, e, 15);
  assert.ok(e.rush > 0 && e.rush < 1);
  move(g, e, 30);
  const at = e.walked;
  move(g, e, 30);
  near(e.walked - at, 3.5 * e.speed);
  assert.equal(g.enemies.length, 5);
});

test('stag and Hart shield only their companions within range, including across lanes', () => {
  for (const [protector, key, radius, damage] of [
    ['s', 'a', 2, 75],
    ['S', 'r', 3, 50],
  ]) {
    const g = new Run(2);
    const guard = spawn(g, protector);
    const e = spawn(g, key);
    e.door = 1;
    e.x += radius;
    g.strike(e, 100, 0);
    near(e.life, 1000 - damage);
    const other = spawn(g, key === 'a' ? 'r' : 'a');
    g.strike(other, 100, 0);
    near(other.life, 900);
    guard.y++;
    g.strike(e, 100, 0);
    near(e.life, 900 - damage);
  }
});

test('spider silk speeds mites for three seconds, Matriarch silk lasts until her death', () => {
  for (const key of ['w', 'W']) {
    const g = new Run();
    g.start();
    const spider = spawn(g, key);
    g.move(spider, step);
    g.elapsed = 2.99;
    const mite = spawn(g, 'a');
    g.move(mite, step);
    near(mite.walked, 1.45 * mite.speed * step);
    g.elapsed = 3;
    g.move(mite, step);
    assert.equal(mite.riding, key === 'W');
    g.strike(spider, 1000, 0);
    g.move(mite, step);
    assert.equal(mite.riding, false);
  }
});

test('bends recharge the Geode king, repeat royal leaps and produce temporary harmless fox decoys', () => {
  for (const key of ['c', 'C', 't', 'T', 'v', 'V']) {
    const g = new Run();
    g.start();
    const e = spawn(g, key);
    e.path = [cell(0, 2), cell(1, 2), cell(1, 3), cell(1, 4), cell(2, 4), cell(3, 4), cell(4, 4)];
    for (let i = 1; i <= 2; i++) {
      if (key.toLowerCase() === 'c') {
        const before = e.life;
        for (let j = 0; j < 4; j++) g.strike(e, 10, 0);
        near(before - e.life, i === 1 || e.boss ? 16 : 40);
      }
      while (e.walked < (i === 1 ? 1 : 3)) g.move(e, step);
      if (key.toLowerCase() === 't') {
        const at = e.walked;
        g.move(e, step);
        near(e.walked - at, step * e.speed * (i === 1 || e.boss ? 4 : 1));
      }
      if (key.toLowerCase() === 'v') {
        const ghosts = g.enemies.filter((o) => o.decoy);
        assert.equal(ghosts.length, e.boss ? i * 2 : 1);
        assert.ok(ghosts.every((o) => !o.harm && !o.bounty && o.walked > 1));
        if (i === 2) {
          const record = { damage: 0, kills: 0 };
          g.strike(ghosts[0], 1000, 0, record);
          assert.deepEqual(record, { damage: 0, kills: 0 });
          for (const ghost of ghosts.slice(1)) {
            move(g, ghost, 60);
            assert.equal(ghost.life, 0);
          }
        }
      }
    }
  }
});

test('only Moonchaser sprints again after a turn and both rest for 0.6 seconds', () => {
  for (const key of ['r', 'R']) {
    const g = new Run();
    g.start();
    const e = spawn(g, key);
    e.path = [
      ...Array.from({ length: 6 }, (_, i) => cell(i, 0)),
      ...Array.from({ length: 8 }, (_, i) => cell(5, i + 1)),
    ];
    while (e.walked < 4) g.move(e, step);
    assert.ok(e.dash > 0);
    while (e.walked < 5) g.move(e, step);
    const bend = e.walked;
    move(g, e, 18);
    near(e.walked, bend);
    g.move(e, step);
    assert.ok(e.walked > bend);
    while (e.walked < 9) g.move(e, step);
    assert.equal(e.dash > 0, e.boss);
  }
});
