const test = require('node:test');
const assert = require('node:assert/strict');
const { Setup, restore } = require('../src/custom.js');
const { Run, cell, Garden, stats } = require('../src/game.js');

function setup(mode = 'Wild Garden') {
  const d = new Setup();
  d.set('seed', 0);
  d.preset('Maze Builder');
  d.mode(mode);
  return d;
}

test('garden modes combine with presets, survive restart and leave ordinary runs alone', () => {
  for (const [i, name] of [
    'Mutations',
    'Crossbreeding',
    'Living Ecosystem',
    'Enemy Carriers',
    'Wild Garden',
  ].entries()) {
    const d = setup(name);
    assert.equal(d.settings.gold, 200);
    const g = new Run(d.build());
    assert.equal(g.map.name, name);
    assert.deepEqual(restore(JSON.parse(JSON.stringify(g.custom))), g.map);
    assert.equal(Garden.active(g.custom).length, i === 4 ? 4 : 1);
    d.mode('Classic');
    assert.equal(new Run(d.build()).garden, null);
  }
  assert.equal(new Run().garden, null);
});

test('older starts remain classic, garden switches mix and invalid settings are rejected', () => {
  const d = setup();
  const saved = JSON.parse(JSON.stringify(d.settings));
  for (const [key] of Garden.options) delete saved[key];
  assert.equal(new Run(restore(saved)).garden, null);
  assert.equal(restore({ ...saved, mutations: 'Every 0' }), null);
  d.set('crossbreeding', 'Off');
  assert.equal(d.build().name, 'Mixed Garden');
  d.preset('Marathon');
  assert.equal(d.build().name, 'Mixed Garden');
  d.preset();
  assert.equal(d.build().name, 'Custom Game');
});

function complete(g) {
  assert.ok(g.start());
  for (let i = 0; i < 6000 && g.phase === 'fight'; i++) g.tick();
  assert.notEqual(g.phase, 'fight');
}
test('drafts block the next wave, repeat on retry, and random picks use the same three options', () => {
  const d = setup('Mutations');
  d.set('mutations', 'Every 2');
  const g = new Run(d.build()),
    retry = new Run(g.source);
  d.set('selection', 'Random');
  const auto = new Run(d.build());
  for (const game of [g, retry, auto]) complete(game);
  assert.equal(g.garden.choices.length, 3);
  assert.deepEqual(g.garden.choices, retry.garden.choices);
  assert.equal(g.start(), false);
  assert.equal(g.garden.choose('invalid'), false);
  assert.equal(auto.garden.choices.length, 0);
  assert.ok(g.garden.choose(auto.garden.lastPick.id));
  assert.equal(g.garden.choose(auto.garden.lastPick.id), false);
  assert.deepEqual(auto.garden.levels, g.garden.levels);
  assert.ok(g.start());
});
test('a 200-wave draft keeps offering three distinct usable choices with restricted towers', () => {
  const d = setup('Mutations');
  d.set('waves', 200);
  d.set('mutations', 'Every 2');
  d.set('towers', [1]);
  const g = new Run(d.build());
  assert.equal(Garden.cards.length, 12);
  for (let i = 1; i < 200; i += 2) {
    g.waveIndex = i;
    g.garden.draft();
    assert.equal(new Set(g.garden.choices.map((c) => c.id)).size, 3);
    assert.ok(g.garden.choices.every((c) => !c.form));
    g.garden.choose(g.garden.choices[0].id);
  }
  assert.equal(
    Object.values(g.garden.levels).reduce((a, b) => a + b),
    100
  );
});

function hybrid(type, trait) {
  const g = new Run(setup('Crossbreeding').build());
  const id = cell(10, 4);
  assert.ok(g.plant(id));
  assert.ok(g.upgrade(id, type));
  assert.ok(g.upgrade(id, type));
  assert.equal(g.graft(id, trait), false);
  assert.ok(g.upgrade(id, type));
  assert.ok(g.graft(id, trait));
  assert.equal(g.graft(id, trait), false);
  assert.ok(g.undo());
  assert.equal(g.plants.get(id).graft, undefined);
  assert.ok(g.graft(id, trait));
  return g;
}

test('every level-three tower offers three distinct grafts with the full roster', () => {
  const g = new Run(setup().build());
  for (const type of g.forms) {
    const partners = g.garden.partners({ type, level: 2 });
    assert.equal(partners.length, 3, 'Graft choices for tower ' + type);
    assert.equal(new Set(partners).size, 3);
    assert.ok(!partners.includes(type));
  }
});

test('graft pairings work in both directions and respect disabled partners', () => {
  const id = cell(10, 4);
  for (const [a, b] of Garden.pairs)
    for (const [type, trait] of [
      [a, b],
      [b, a],
    ]) {
      const g = hybrid(type, trait);
      assert.ok(g.upgrade(id, type));
      assert.equal(g.plants.get(id).graft, trait);
      complete(g);
      assert.ok(g.sell(id));
      assert.equal(g.gold, 226);
    }
  const d = setup('Crossbreeding');
  d.toggle(5);
  assert.deepEqual(new Run(d.build()).garden.partners({ type: 1, level: 2 }), [4, 9]);
  d.toggle(9);
  assert.deepEqual(new Run(d.build()).garden.partners({ type: 1, level: 2 }), [4]);
});

function enemy(g, x = 11, y = 4, hp = 500) {
  g.spawn(g.wave.wave[0]);
  const e = g.enemies.at(-1);
  Object.assign(e, { x, y, life: hp, hp, resist: {}, bounty: 0 });
  return e;
}

test('graft traits apply on hits, kills, chains, and through neighboring plants', () => {
  const id = cell(10, 4);
  for (const [a, b] of Garden.pairs)
    for (const [type, trait] of [
      [a, b],
      [b, a],
    ]) {
      const g = hybrid(type, trait),
        t = g.plants.get(id);
      g.start();
      const first = enemy(g),
        second = enemy(g, 11, 5);
      first.left = 1;
      second.left = 2;
      if (trait === 1 || trait === 7) first.life = 1;
      if (trait === 9) first.life = second.life = 200;
      if (t.extra) {
        assert.equal(t.extra.type, trait);
        g.fire(t.extra, 0);
        if (g.shells.length) g.blast(first, g.shells[0]);
        assert.ok(first.life < 500);
        assert.equal(first.pollen, trait);
        continue;
      }
      g.fire(t, 0);
      if (type === 3) g.blast(first, g.shells[0]);
      if (trait === 1 || trait === 7) assert.ok(second.life < 500);
      if (trait === 8) assert.equal(g.haste({ id: cell(11, 4) }), 0.3);
      if (trait === 5) assert.equal(first.poisonTime, 4);
      if (trait === 6) assert.equal(first.slowTime, 2.5);
      if (trait === 9) {
        const target = type === 12 ? second : first;
        assert.ok(target.life <= 200 - t.damage * 1.5);
        if (type === 10) assert.equal(second.life, 200 - t.damage * 1.5);
      }
      if (trait === 12) assert.equal(first.life, 500 - t.damage * 1.1);
    }
});

test('the first three carriers per burrow plant, accelerate, and chill. Seedlings spare their carrier', () => {
  const d = setup('Enemy Carriers');
  d.set('entrances', 2);
  const g = new Run(d.build());
  const paths = g.paths;
  g.start();
  const seed = enemy(g),
    nectar = enemy(g),
    frost = enemy(g),
    plain = enemy(g);
  assert.deepEqual(
    g.enemies.map((e) => e.role),
    ['Seeds', 'Nectar', 'Frost', undefined]
  );
  g.spawn({ ...g.wave.wave[0], door: 1 });
  assert.equal(g.enemies.at(-1).role, 'Seeds');
  assert.equal(g.haste({ x: 10, y: 4, id: cell(10, 4) }), 0.6);
  g.strike(frost, 500, 0);
  assert.equal(plain.slowTime, 3);
  g.strike(nectar, 500, 0);
  assert.equal(g.haste({ x: 10, y: 4, id: cell(10, 4) }), 0);
  seed.path = [cell(9, 4), cell(10, 4), cell(10, 5)];
  seed.speed = 1;
  seed.slowTime = 0;
  g.move(seed, 1);
  assert.equal(g.garden.sprouts.length, 1);
  g.fire(g.garden.sprouts[0], 0);
  assert.equal(seed.life, 500);
  assert.equal(plain.life, 490);
  assert.equal(g.paths, paths);
});

test('a Venom × Bloom carrier plants temporary twins near water, with one planting per tile', () => {
  const g = new Run(setup().build()),
    id = cell(10, 4);
  g.map.water = [cell(11, 5)];
  assert.ok(g.plant(id));
  for (let i = 0; i < 3; i++) assert.ok(g.upgrade(id, 5));
  assert.ok(g.graft(id, 7));
  g.garden.levels.trail = 1;
  g.start();
  const e = enemy(g);
  e.role = undefined;
  e.path = [cell(11, 3), cell(11, 4), cell(12, 4)];
  e.speed = 1;
  g.fire(g.plants.get(id), 0);
  g.move(e, 1);
  assert.deepEqual(
    g.garden.sprouts.map((p) => p.type),
    [7, 7]
  );
  g.strike(e, 1000, 1);
  assert.equal(g.garden.sprouts.length, 2);
  while (g.phase === 'fight') g.tick();
  assert.ok(g.start());
  assert.equal(g.garden.sprouts.length, 0);
});

test('grass sprouts, stone shards, ice and thorn bursts chain without paying twice', () => {
  const g = new Run(setup('Living Ecosystem').build());
  g.start();
  const a = enemy(g),
    b = enemy(g);
  a.path = b.path = [cell(11, 4)];
  g.map.stone = [cell(10, 4)];
  g.strike(a, 500, 0);
  assert.equal(b.life, 325);
  assert.equal(g.garden.sprouts.length, 1);
  g.garden.levels = { shatter: 1, thorns: 1 };
  g.garden.kills = 3;
  const c = enemy(g);
  c.path = b.path;
  b.slowTime = 1;
  g.strike(b, 500, 0);
  assert.equal(c.life <= 0, true);
  assert.equal(g.garden.kills, 5);
  assert.equal(g.garden.sprouts.length, 1);
});

test('chilled targets reflect a single beam. Other mutations affect movement, cooldowns and rewards', () => {
  const g = new Run(setup('Mutations').build()),
    id = cell(10, 4);
  g.plant(id);
  g.plant(cell(9, 4));
  g.start();
  const t = g.plants.get(id);
  g.garden.levels = {
    crystal: 1,
    ice: 1,
    turn: 1,
    spores: 1,
    roots: 1,
    pulse: 1,
    gold: 1,
    sap: 1,
    spring: 1,
  };
  g.spawned = 3;
  const a = enemy(g),
    b = enemy(g, 11, 5);
  assert.equal(a.slowTime, 6);
  g.beam(Object.assign({ x: 10, y: 4 }, stats(4)), a, g.enemies);
  assert.equal(a.life, 486);
  assert.equal(b.life, 486);
  assert.equal(g.haste(t), 0.1);
  g.garden.turn(a, id);
  assert.equal(a.life, 456);
  t.cd = 1;
  g.garden.kills = 2;
  a.path = [cell(11, 4)];
  g.strike(a, 500, 1);
  assert.equal(t.cd, 0.5);
  assert.equal(b.poisonTime, 4);
  assert.equal(g.garden.sprouts.length, 1);
  const gold = g.gold;
  g.hp = 95;
  g.garden.kills = 4;
  g.strike(b, 500, 1);
  assert.equal(g.gold, gold + 3);
  assert.equal(g.hp, 96);
});
