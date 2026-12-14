const test = require('node:test');
const assert = require('node:assert/strict');
const { Setup, restore } = require('../src/custom.js');
const { Run, cell, Garden, step, species } = require('../src/game.js');

function setup(mode = 'Wild Garden') {
  const d = new Setup();
  d.set('seed', 0);
  d.preset('Maze Builder');
  d.mode(mode);
  return d;
}
function battle(...ids) {
  const g = new Run(setup(ids.length ? 'Mutations' : 'Living Ecosystem').build());
  for (const id of ids) {
    g.garden.choices = Garden.cards;
    assert.ok(g.garden.choose(id));
  }
  assert.ok(g.start());
  return g;
}
function mob(g, x = 7, y = 5, hp = 100) {
  const e = g.spawn({ ...species.a, hp, key: 'a', bounty: 1, door: 0, resist: {} });
  return Object.assign(e, { x, y, walked: 3 });
}
function finish(g) {
  for (let i = 0; i < 6000 && g.phase === 'fight'; i++) g.tick();
  assert.notEqual(g.phase, 'fight');
}

test('Classic, either rule or both survive presets and restores', () => {
  assert.deepEqual(Garden.modes, ['Classic', 'Mutations', 'Living Ecosystem', 'Wild Garden']);
  for (const name of Garden.modes) {
    const d = setup(name);
    d.preset('Marathon');
    const g = new Run(d.build());
    assert.equal(Garden.name(g.custom), name);
    assert.equal(!!g.garden, name !== 'Classic');
    assert.deepEqual(restore(JSON.parse(JSON.stringify(g.custom))), g.map);
  }
  const old = setup().settings;
  for (const [key] of Garden.options) delete old[key];
  assert.equal(new Run(restore(old)).garden, null);
  assert.equal(new Run(restore({ ...old, mutations: 'Every 3' })).garden.choices.length, 3);
  assert.equal(restore({ ...old, mutations: 'Every 0' }), null);
  assert.equal(new Run().garden, null);
});

test('the first draft blocks the wave and the garden cannot clear seed 7 on its own', () => {
  const d = new Setup();
  d.set('seed', 7);
  d.mode('Wild Garden');
  const g = new Run(d.build());
  assert.equal(g.start(), false);
  assert.equal(g.garden.choose('unknown'), false);
  assert.equal(g.garden.choose('keep'), false);
  g.garden.choose(g.garden.choices[0].id);
  assert.ok(g.start());
  finish(g);
  assert.equal(g.plants.size, 0);
  assert.ok(g.hp < g.maxHp);
  assert.equal(g.garden.recap.length, 2);
});

test('short games fill on 1, 2, 3 and a restricted Marathon never forces a replacement', () => {
  const d = setup('Mutations');
  d.set('towers', [1]);
  d.set('resistances', 'Off');
  for (const waves of [5, 200]) {
    d.set('waves', waves);
    const g = new Run(d.build());
    const garden = g.garden;
    for (let wave = 1; wave <= waves; wave++) {
      g.waveIndex = wave - 1;
      if (wave > 1) garden.draft();
      const scheduled =
        waves === 5 ? wave <= 3 : [1, 4, 7].includes(wave) || (wave > 7 && (wave - 7) % 5 === 0);
      assert.equal(garden.choices.length, scheduled ? 3 : 0);
      if (!scheduled) continue;
      assert.equal(new Set([...garden.choices, ...garden.picks]).size, 3 + garden.picks.length);
      assert.ok(garden.choices.every((card) => card.id !== 'ring'));
      const before = garden.picks.slice();
      const next = garden.choices[0];
      if (garden.swapping && wave % 2 === 0) {
        assert.ok(garden.choose('keep'));
        assert.deepEqual(garden.picks, before);
      } else {
        assert.ok(garden.choose(next.id));
        if (before.length === 3) {
          assert.equal(g.start(), false);
          assert.deepEqual(garden.picks, before);
          assert.ok(garden.choose(before[1].id));
          assert.deepEqual(garden.picks, [before[0], next, before[2]]);
        }
      }
      assert.equal(garden.choices.length, 0);
    }
    assert.equal(garden.picks.length, 3);
  }
});

test('random opening picks come from the same three and never alter the visit draw', () => {
  const d = setup();
  const g = new Run(d.build());
  d.set('selection', 'Random');
  const auto = new Run(d.build());
  const retry = new Run(auto.source);
  assert.equal(auto.garden.lastPick, retry.garden.lastPick);
  assert.ok(g.garden.choose(auto.garden.lastPick.id));
  for (const run of [g, auto]) {
    assert.ok(run.start());
    finish(run);
  }
  assert.deepEqual(auto.garden.recap, g.garden.recap);
  assert.equal(auto.hp, g.hp);
});

test('retreat counts for bleeding and stops before the entrance without triggering another bend', () => {
  const g = battle('moon', 'thorn', 'fire');
  const e = mob(g);
  e.path = [cell(1, 1), cell(1, 2), cell(1, 3), cell(2, 3), cell(3, 3), cell(4, 3), cell(5, 3)];
  e.speed = 1;
  e.traveled = 3;
  g.strike(e, 1, 1);
  g.move(e, 0.1);
  assert.equal(g.garden.scores.moon.count, 1);
  const life = e.life;
  g.move(e, 1);
  g.move(e, 1);
  assert.ok(Math.abs(e.walked - 1.1) < 1e-8);
  assert.ok(e.life < life);
  assert.equal(g.garden.scores.fire.count, 0);
  g.move(e, 1);
  assert.equal(g.garden.scores.fire.count, 1);
  assert.equal(g.garden.fx.apply(e, 'frightened'), false);
});

test('fairy rings follow paid plants, including undo, and only suppress resistance locally', () => {
  const g = new Run(setup().build());
  g.garden.choices = Garden.cards;
  g.garden.choose('ring');
  const tiles = [cell(6, 5), cell(8, 5), cell(7, 4), cell(7, 6)];
  for (const id of tiles) assert.ok(g.plant(id));
  assert.equal(g.garden.rings.length, 1);
  g.undo();
  assert.equal(g.garden.rings.length, 0);
  g.plant(tiles[3]);
  g.start();
  const e = mob(g);
  e.resist = { 1: 0.5 };
  g.garden.moved(e, 0);
  g.strike(e, 10, 1);
  assert.equal(e.life, 90);
  g.garden.fx.tick(2);
  g.strike(e, 10, 1);
  assert.equal(e.life, 85);
});

test('the fifth death shares status time and the tenth returns a ghost that hits once per target', () => {
  const g = battle('blood', 'ghost');
  const survivor = mob(g);
  for (let i = 1; i <= 10; i++) {
    const victim = mob(g);
    victim.path = [cell(4, 5), cell(5, 5), cell(6, 5), cell(7, 5), cell(8, 5)];
    if (i === 5) g.garden.fx.apply(victim, 'poisoned', { damage: 6, duration: 1.1 });
    g.strike(victim, 200, 1);
  }
  assert.equal(survivor.poisonTime, 1.1);
  assert.equal(g.garden.ghosts.length, 1);
  g.garden.tick(step);
  const life = survivor.life;
  assert.ok(life < 100);
  g.garden.tick(step);
  assert.equal(survivor.life, life);
  assert.equal(g.garden.ghosts[0].at < 3, true);
});

test('mirror every form across the board except Beam without another occupancy or full strength kill', () => {
  for (let type = 0; type <= 12; type++) {
    const g = battle('mirror');
    const id = cell(10, 4);
    assert.ok(g.plant(id));
    if (type) assert.ok(g.upgrade(id, type));
    assert.equal(g.plants.size, 1);
    const t = g.garden.mirrors.get(cell(7, 6));
    if (type === 4) {
      assert.equal(t, undefined);
      continue;
    }
    assert.equal(t.type, type);
    const e = mob(g);
    if (type === 8) assert.ok(g.haste({ id: cell(8, 6) }) > 0);
    else {
      g.fire(t, 0);
      if (type === 3) g.blast(e, g.shells[0]);
      assert.ok(e.life > 0 && e.life < e.hp, 'form ' + type);
      assert.equal(g.garden.scores.mirror.count, 1);
    }
  }
});

test('a reflected Solo Beacon boosts exactly one neighbor even when a plant shares its tile', () => {
  const g = battle('mirror');
  const beacon = cell(10, 4), bud = cell(11, 4), opposite = cell(6, 6);
  g.plant(beacon);
  g.upgrade(beacon, 8);
  g.upgrade(beacon, 8, 2);
  g.plant(bud);
  const bonus = g.plants.get(beacon).haste;
  const reflected = g.garden.mirrors.get(opposite);
  assert.equal(g.haste(reflected), bonus * 0.35);
  g.plant(opposite);
  g.upgrade(opposite, 1);
  assert.equal(g.haste(g.plants.get(opposite)), bonus * 0.35);
  assert.equal(g.haste(reflected), 0);
  assert.equal(g.haste(g.plants.get(bud)), bonus);
  assert.equal(g.haste(g.garden.mirrors.get(bud)), 0);
});

function visit(kind) {
  const g = battle();
  const visits = g.garden.spirits;
  visits.kind = kind;
  visits.at = 0;
  g.plant(cell(7, 4));
  const e = mob(g);
  const far = mob(g, 14);
  visits.tick(g.garden);
  assert.ok(visits.visitor.warning);
  g.elapsed = visits.visitor.starts;
  return { g, visits, e, far, fx: g.garden.fx };
}

test('Grave Robber takes a local effect, returns it and creates one explosion', () => {
  const { g, visits, e, far, fx } = visit(0);
  fx.apply(e, 'marked', { duration: 4, bonus: 0.25 });
  visits.tick(g.garden);
  assert.equal(fx.get(e, 'marked'), undefined);
  const other = mob(g, 8);
  g.elapsed += 2;
  visits.tick(g.garden);
  assert.ok(fx.get(e, 'marked'));
  assert.ok(fx.get(e, 'volatile'));
  g.strike(e, 500, 1);
  assert.ok(other.life < 100);
  assert.equal(far.life, 100);
});

test('Dream Bat slows but never stops plants, wakes once and avoids the same spot', () => {
  const { g, visits, e, far } = visit(1);
  const t = g.plants.get(cell(7, 4));
  assert.equal(g.haste(t), 0);
  visits.tick(g.garden);
  assert.equal(g.haste(t), -0.4);
  g.elapsed += 3;
  visits.tick(g.garden);
  assert.equal(g.haste(t), 0);
  assert.equal(g.garden.fx.travel(e, 1), -1);
  assert.equal(g.garden.fx.travel(far, 1), 1);
  visits.start((n) => 1 % n);
  visits.at = 0;
  visits.tick(g.garden);
  assert.equal(visits.visitor, null);
  visits.start((n) => 1 % n);
  visits.at = 0;
  visits.tick(g.garden);
  assert.ok(visits.visitor.warning);
});

test('a visitor waits until a fight is within reach of a plant', () => {
  const g = battle();
  const visits = g.garden.spirits;
  visits.kind = 2;
  visits.at = 0;
  g.plant(cell(7, 4));
  const e = mob(g, 14);
  visits.tick(g.garden);
  assert.equal(visits.visitor, null);
  e.x = 7;
  visits.tick(g.garden);
  assert.equal(visits.visitor.x, 7);
  assert.equal(visits.inside(e), false);
});

test('retreat stops at a newly planted square and bleeding can prevent a last-step leak', () => {
  const g = battle('thorn');
  const e = mob(g);
  e.speed = 1;
  e.walked = 5.2;
  assert.ok(g.plant(e.path[4]));
  assert.ok(g.garden.fx.apply(e, 'frightened'));
  g.move(e, 0.3);
  assert.equal(e.walked, 5);
  g.move(e, 0.3);
  assert.ok(e.walked > 5);
  e.walked = e.path.length - 1.1;
  e.life = 1.01;
  g.strike(e, 1, 0);
  g.move(e, 0.2);
  assert.equal(g.hp, g.maxHp);
  assert.equal(g.garden.scores.thorn.kills, 1);
});

test('Hungry Mushroom poisons after three deaths and Moon Weaver links nearby survivors only', () => {
  const { g, visits, e, far } = visit(2);
  visits.tick(g.garden);
  for (let i = 0; i < 3; i++) g.strike(mob(g), 150, 1);
  visits.tick(g.garden);
  assert.ok(e.poisonTime > 0);
  assert.equal(far.poisonTime, 0);
  const web = visit(3);
  const linked = mob(web.g);
  web.visits.tick(web.g.garden);
  web.g.strike(web.e, 30, 1);
  assert.deepEqual([web.e.life, linked.life, web.far.life], [70, 91, 100]);
});

test('Blood Sacrifice spreads both a real Frost hit and the Mushroom’s poison beyond the circle', () => {
  const g = new Run(setup().build());
  g.garden.choices = Garden.cards;
  g.garden.choose('blood');
  const id = cell(7, 4);
  g.plant(id);
  g.upgrade(id, 6);
  g.start();
  const v = g.garden.spirits;
  v.at = 0;
  v.kind = 2;
  const target = mob(g);
  const far = mob(g, 14);
  v.tick(g.garden);
  g.elapsed = v.visitor.starts;
  v.tick(g.garden);
  for (let i = 0; i < 4; i++) g.strike(mob(g), 120, 1);
  v.tick(g.garden);
  g.fire(g.plants.get(id), 0);
  assert.ok(target.slowTime && target.poisonTime);
  assert.equal(far.slowTime + far.poisonTime, 0);
  g.strike(target, 100, 1);
  assert.equal(far.slowTime, target.slowTime);
  assert.equal(far.poisonTime, target.poisonTime);
  assert.equal(g.garden.scores.blood.count, 1);
});
