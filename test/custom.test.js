const test = require('node:test');
const assert = require('node:assert/strict');
const { Run, routes, edgeTile, field, maps, bosses, species, baseHealth } = require('../src/game.js');
const { Setup, restore } = require('../src/custom.js');

test('custom previews always have the requested terrain and open paths to the nest', () => {
  const counts = { None: 0, Sparse: 9, Normal: 18, Dense: 30, 'Very dense': 44 };
  const draft = new Setup();
  for (const [density, count] of Object.entries(counts)) {
    draft.set('obstacles', density);
    for (const terrain of ['Mixed', 'Water', 'Rocks']) {
      draft.set('terrain', terrain);
      for (let n = 1; n <= 4; n++) {
        draft.set('entrances', n);
        for (let i = 0; i < 10; i++) {
          draft.set('seed', (i * 1234567 + n) >>> 0);
          const map = draft.preview;
          const { stone, water, build, entrances } = map;
          assert.equal(stone.length + water.length, count);
          if (terrain === 'Water') assert.equal(stone.length, 0);
          if (terrain === 'Rocks') assert.equal(water.length, 0);
          if (terrain === 'Mixed' && count) assert.ok(stone.length && water.length);
          assert.equal(entrances.length, n);
          for (const id of [map.gate, ...entrances]) {
            assert.ok(!field.includes(id));
            assert.ok(build.includes(edgeTile(id)));
            assert.equal(routes(map, new Set([edgeTile(id)])), null);
          }
          const cells = [...stone, ...water, ...build];
          assert.equal(cells.length, field.length);
          assert.deepEqual(new Set(cells), new Set(field));
          assert.equal(routes(map, new Set()).length, n);
        }
      }
    }
  }
});

test('each preset replaces the previous rules, and randomizing and editing preserve the original run', () => {
  const draft = new Setup();
  draft.preset('Last Stand');
  assert.equal(draft.settings.difficulty, 'Expert');
  assert.equal(draft.settings.health, 1);
  draft.preset('Overgrown');
  assert.equal(draft.preview.entrances.length, 3);
  assert.equal(draft.settings.obstacles, 'Dense');
  assert.equal(draft.settings.health, 100);
  draft.preset('Quick Play');
  assert.equal(draft.build().waves.length, 10);
  draft.preset('Maze Builder');
  assert.equal(draft.preview.water.length + draft.preview.stone.length, 0);
  assert.equal(draft.settings.gold, 200);
  draft.set('composition', 'Random');
  const g = new Run(draft.build());
  assert.deepEqual(g.paths, routes(draft.preview, new Set()));
  draft.toggle(1);
  draft.reroll();
  assert.notEqual(draft.preview.gate, g.map.gate);
  assert.deepEqual(g.forms, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  assert.deepEqual(new Run(g.source).map, g.map);
  assert.deepEqual(restore(JSON.parse(JSON.stringify(g.custom))), g.map);
  assert.equal(restore({ ...g.custom, waves: 500 }), null);
  assert.equal(restore({ ...g.custom, towers: [] }), null);
  assert.equal(restore(null), null);
});

test('Balanced revisits a seeded pair, changes it on the next cycle and splits multi-entrance attacks', () => {
  const draft = new Setup();
  draft.set('waves', 50);
  draft.set('seed', 0);
  draft.set('entrances', 2);
  const { waves } = draft.build();
  const pair = (w) => w.roster.map((p) => p.key);
  assert.deepEqual(pair(waves[8]), pair(waves[18]));
  assert.notDeepEqual(pair(waves[8]), pair(waves[28]));
  assert.notEqual(waves[15].roster[0].entry, waves[15].roster[1].entry);
  draft.set('seed', 1);
  assert.notDeepEqual(pair(draft.build().waves[8]), pair(waves[8]));
});

test('Marathon keeps campaign pacing through 20, then increases health through 200 with bounded packs', () => {
  const draft = new Setup();
  draft.preset('Marathon');
  draft.set('seed', 7);
  const { waves } = draft.build();
  assert.equal(waves.length, 200);
  for (let i = 0; i < 20; i++) {
    assert.equal(waves[i].budget, maps[0].waves[i].budget);
    for (const e of waves[i].wave) assert.equal(e.hp, Math.round(baseHealth(i) * species[e.key].hp));
  }
  for (let i = 20; i < 200; i++) {
    assert.ok(waves[i].wave.length <= 30);
    const unit = waves[i].wave[0],
      earlier = waves[i - 20].wave[0];
    assert.ok(unit.hp / species[unit.key].hp > earlier.hp / species[earlier.key].hp);
  }
  const rotation = waves.flatMap((w) => w.roster.filter((p) => p.boss).map((p) => p.key));
  assert.equal(rotation.length, 20);
  assert.deepEqual(new Set(rotation.slice(0, 10)), new Set(bosses));
  assert.deepEqual(rotation.slice(10), rotation.slice(0, 10));
  assert.equal(waves[99].roster[0].bossLevel, 1);
  assert.equal(waves[109].roster[0].bossLevel, 2);
  assert.equal(waves[199].roster[0].bossLevel, 2);
  assert.ok(waves.at(-1).wave.some((e) => e.boss));
});

test('each family levels up on return, caps at three and resets on a new custom game', () => {
  const draft = new Setup();
  draft.set('seed', 9);
  draft.set('waves', 200);
  draft.set('boss', 'Every 5');
  const map = draft.build();
  const names = new Set(),
    sprites = new Set();
  for (let encounter = 0; encounter < 40; encounter++) {
    const i = 5 * encounter + 4;
    const { roster, wave, title, budget } = map.waves[i];
    const boss = roster[0];
    const level = Math.min(3, 1 + Math.floor(encounter / 10));
    const key = bosses[(9 + encounter) % 10];
    assert.equal(boss.key, key);
    assert.equal(boss.bossLevel, level);
    assert.ok(title.includes(boss.name));
    const extra = i - 19;
    const health = i < 20 ? baseHealth(i) : baseHealth(19) * (1 + extra / 12 + (extra / 100) ** 2);
    for (const e of wave) {
      const base = Math.round(health * species[e.key].hp);
      assert.equal(e.hp, e.boss ? Math.round((base * [0, 100, 115, 130][level]) / 100) : base);
      if (e.boss) {
        assert.equal(e.sprite, boss.sprite);
        assert.equal(e.phase, boss.phase);
        assert.equal(e.name, boss.name);
      }
    }
    assert.equal(
      wave.reduce((sum, e) => sum + e.bounty, 0),
      budget
    );
    names.add(boss.name);
    sprites.add(boss.sprite);
  }
  assert.equal(names.size, 30);
  assert.equal(sprites.size, 30);
  assert.deepEqual(restore(map.custom).waves, map.waves);
  draft.set('boss', 'Final only');
  assert.equal(draft.build().waves.at(-1).roster[0].name, 'Crown eater');
});

test('boss intervals, composition, difficulty, resistances and income apply to the actual spawns', () => {
  const draft = new Setup();
  draft.set('entrances', 4);
  draft.set('waves', 15);
  draft.set('income', 75);
  draft.set('difficulty', 'Hard');
  draft.set('resistances', 'Off');
  for (const [name, first] of [
    ['Fast', 'r'],
    ['Heavy', 's'],
    ['Swarms', 'a'],
  ]) {
    draft.set('composition', name);
    assert.equal(draft.build().waves[0].wave[0].key, first);
  }
  for (const [setting, expected] of [
    ['Off', []],
    ['Every 5', [5, 10, 15]],
    ['Every 10', [10]],
    ['Final only', [15]],
  ]) {
    draft.set('boss', setting);
    const g = new Run(draft.build());
    const bosses = [];
    assert.equal(g.wave.wave[0].hp, 26);
    for (const [i, { wave, budget }] of g.map.waves.entries()) {
      if (wave.some((e) => e.boss)) bosses.push(i + 1);
      assert.equal(budget, Math.round((26 + 2 * i) * 0.75));
      assert.equal(
        wave.reduce((sum, e) => sum + e.bounty, 0),
        budget
      );
      assert.ok(wave.every((e) => !Object.keys(e.resist).length && g.paths[e.door]));
    }
    assert.deepEqual(bosses, expected);
  }
  draft.set('resistances', 'On');
  assert.ok(draft.build().waves.some((w) => w.wave.some((e) => Object.keys(e.resist).length)));
});

test('allowed forms and selling limits apply in the simulation, with upgrades included and undo intact', () => {
  const draft = new Setup();
  draft.set('health', 25);
  draft.set('gold', 100);
  for (const id of draft.settings.towers.slice()) if (id !== 5) draft.toggle(id);
  draft.toggle(5);
  for (const rate of [100, 70, 50, 25, 0]) {
    draft.set('selling', rate);
    const g = new Run(draft.build());
    assert.equal(g.hp, 25);
    assert.deepEqual(g.forms, [5]);
    const id = g.map.build.find((id) => g.previews.get(id));
    assert.ok(g.plant(id));
    assert.equal(g.upgrade(id, 1), false);
    assert.ok(g.upgrade(id, 5));
    assert.ok(g.upgrade(id, 5));
    const refund = Math.floor((45 * rate) / 100);
    assert.equal(g.refund(id), refund);
    assert.equal(g.sell(id), rate > 0);
    assert.equal(g.gold, 55 + refund);
    if (rate) assert.ok(g.undo());
    assert.equal(g.gold, 55);
    assert.ok(g.plants.has(id));
  }
});
