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
  g.garden.choose(g.garden.choices[0].id);
  assert.ok(g.start());
  finish(g);
  assert.equal(g.plants.size, 0);
  assert.ok(g.hp < g.maxHp);
  assert.equal(g.garden.recap.length, 2);
});

test('five-wave games and restricted Marathons keep the same three mutations through the last wave', () => {
  const d = setup('Mutations');
  d.set('towers', [1]);
  d.set('resistances', 'Off');
  for (const waves of [5, 200]) {
    d.set('waves', waves);
    const g = new Run(d.build());
    const garden = g.garden;
    const picks = [];
    for (let wave = 1; wave <= waves; wave++) {
      g.waveIndex = wave - 1;
      if (wave > 1) garden.draft();
      const scheduled = waves === 5 ? wave <= 3 : [1, 4, 7].includes(wave);
      assert.equal(garden.choices.length, scheduled ? 3 : 0);
      assert.deepEqual(garden.picks, picks);
      if (!scheduled) continue;
      assert.equal(new Set([...garden.choices, ...garden.picks]).size, 3 + garden.picks.length);
      const next = garden.choices[0];
      assert.ok(garden.choose(next.id));
      picks.push(next);
      assert.equal(garden.choices.length, 0);
    }
    assert.equal(garden.picks.length, 3);
  }
});

test('random picks come from the same offers and never alter the visit draw', () => {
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
  for (let wave = 3; wave <= auto.map.waves.length; wave++) {
    auto.waveIndex = wave - 1;
    auto.garden.draft();
    assert.equal(auto.garden.choices.length, 0);
    assert.equal(!!auto.garden.lastPick, wave === 4 || wave === 7);
  }
  assert.equal(auto.garden.picks.length, 3);
});

test('retreat counts for bleeding and stops before the entrance without triggering another bend', () => {
  const g = battle('moon', 'thorn', 'fire');
  const e = mob(g);
  e.path = [cell(1, 1), cell(1, 2), cell(1, 3), cell(2, 3), cell(3, 3), cell(4, 3), cell(5, 3), cell(6, 3), cell(7, 3)];
  e.speed = 1;
  e.walked = e.traveled = 4;
  g.strike(e, 1, 1);
  g.move(e, 0.1);
  assert.equal(g.garden.scores.moon.count, 1);
  const life = e.life;
  const late = mob(g);
  assert.equal(g.garden.fx.get(late, 'frightened'), undefined);
  for (let i = 0; i < 4; i++) g.move(e, 1);
  assert.ok(Math.abs(e.walked - 0.1) < 1e-8);
  assert.equal(life - e.life, 14);
  assert.equal(g.garden.scores.fire.count, 0);
  assert.equal(g.garden.scores.moon.tiles, 4);
  g.move(e, 1);
  g.move(e, 1);
  assert.equal(g.garden.scores.fire.count, 1);
  assert.equal(g.garden.fx.apply(e, 'frightened'), false);
  late.traveled = late.left;
  g.garden.moved(late, 0);
  assert.equal(g.garden.scores.moon.count, 2);
});

test('fairy rings follow paid plants, including undo, and only suppress resistance locally', () => {
  const g = new Run(setup().build());
  g.garden.choices = Garden.cards;
  g.garden.choose('ring');
  const tiles = [cell(6, 5), cell(8, 5)];
  for (const id of tiles) assert.ok(g.plant(id));
  assert.equal(g.garden.rings.length, 1);
  g.undo();
  assert.equal(g.garden.rings.length, 0);
  g.plant(tiles[1]);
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

test('a ring slows even unarmored enemies without extending or stacking with Frost', () => {
  const g = battle('ring');
  assert.ok(g.plant(cell(7, 4)));
  assert.ok(g.plant(cell(8, 5)));
  assert.equal(g.garden.rings.length, 0);
  assert.ok(g.plant(cell(7, 6)));
  assert.equal(g.garden.rings.length, 1);
  const e = mob(g);
  e.speed = 1;
  g.garden.moved(e, 0);
  g.garden.fx.apply(e, 'chilled', { slow: 0.5, duration: 0.4 });
  g.move(e, 1);
  assert.equal(e.slowTime, 0);
  assert.ok(Math.abs(e.walked - (3 + 0.4 * 0.5 + 0.6 * 0.75)) < 1e-8);
  assert.ok(Math.abs(g.garden.scores.ring.chill - 0.15) < 1e-8);
});

test('a ghost travels backwards every two kills, hitting two distinct survivors at most', () => {
  const g = battle('ghost');
  const first = mob(g);
  g.strike(mob(g), 200, 1);
  assert.equal(g.garden.ghosts.length, 0);
  const victim = mob(g);
  victim.path = [cell(4, 5), cell(5, 5), cell(6, 5), cell(7, 5), cell(8, 5)];
  g.strike(victim, 200, 1);
  g.garden.tick(step);
  assert.ok(g.garden.ghosts[0].at < 3);
  assert.equal(first.life, 85);
  const second = mob(g, 7, 5, 200);
  const third = mob(g);
  g.garden.tick(step);
  assert.deepEqual([first.life, second.life, third.life], [85, 170, 100]);
  assert.equal(g.garden.ghosts.length, 0);
  assert.equal(g.garden.scores.ghost.damage, 45);
});

test('one trail per bend burns the leader and followers at the advertised wave rate', () => {
  const g = battle('fire');
  const leader = mob(g);
  const follower = mob(g);
  const garden = g.garden;
  const bend = cell(7, 5);
  garden.turn(leader, bend);
  garden.turn(follower, bend);
  assert.equal(garden.fx.get(follower, 'burning'), undefined);
  garden.moved(leader, 0.1);
  const rate = garden.fx.get(leader, 'burning').damage;
  assert.ok(garden.notes[0].tip.startsWith(Number(rate.toFixed(1)) + ' damage/s'));
  garden.tick(1);
  assert.equal(leader.life, 100 - rate);
  assert.equal(follower.life, leader.life);
  leader.x++;
  garden.tick(1);
  assert.equal(garden.fx.trails.size, 0);
  assert.equal(garden.scores.fire.count, 1);
  assert.equal(garden.scores.fire.damage, rate * 3);
});

test('Blood Sacrifice speeds up cooldowns, refreshes without stacking and ends with the wave', () => {
  const g = battle('blood');
  const t = { cd: 5, x: 1, y: 1, range: 1 };
  assert.equal(g.haste(t), 0);
  g.strike(mob(g), 100, 0);
  assert.equal(g.haste({ thorns: true }), 0);
  g.fire(t, 1);
  assert.equal(t.cd, 3.6);
  g.elapsed = 2;
  g.strike(mob(g), 100, 0);
  g.elapsed = 4;
  assert.equal(g.haste(t), 0.4);
  assert.ok(g.garden.lit(g.garden.picks[0]));
  g.elapsed = 5;
  assert.equal(g.haste(t), 0);
  g.strike(mob(g), 100, 0);
  g.garden.finish();
  assert.equal(g.haste(t), 0);
});

test('lightning targets the leader even alone, then chains once within two tiles and skips decoys', () => {
  const g = battle('storm');
  const leader = mob(g);
  leader.left = 1;
  const decoy = Object.assign(mob(g), { decoy: true, left: 0 });
  g.elapsed = 1.5;
  g.garden.tick(step);
  const damage = 100 - leader.life;
  assert.ok(damage > 0);
  assert.match(g.garden.notes[0].tip, new RegExp('^' + damage + ' damage per hit'));
  const far = mob(g, 12);
  const near = mob(g, 8);
  g.elapsed += 2;
  g.garden.tick(step);
  assert.equal(leader.life, 100 - damage);
  g.elapsed += 1;
  g.garden.tick(step);
  assert.equal(leader.life, 100 - 2 * damage);
  assert.deepEqual([decoy.life, far.life, near.life], [100, 100, 100 - damage]);
  assert.equal(g.garden.scores.storm.count, 3);
});

test('Last Wishes marks alternating arrivals, passes once and credits only bonus health removed', () => {
  const g = battle('wake');
  while (g.spawned < 3) g.tick();
  const [a, b, c] = g.enemies;
  const fx = g.garden.fx;
  assert.ok(fx.get(a, 'haunted'));
  assert.ok(fx.get(c, 'haunted'));
  assert.equal(fx.get(b, 'marked'), undefined);
  const source = { damage: 0, kills: 0 };
  a.life = 12;
  g.strike(a, 10, 1, source);
  assert.equal(source.damage, 10);
  assert.equal(source.kills, 1);
  assert.equal(g.garden.scores.wake.damage, 2);
  assert.ok(fx.get(b, 'marked'));
  assert.equal(fx.get(b, 'haunted'), undefined);
  g.strike(b, 4, 1, source);
  assert.equal(g.garden.scores.wake.damage, 4);
  assert.match(g.garden.notes[0].title, /[+]4 damage/);
  fx.tick(30);
  assert.equal(fx.get(b, 'marked'), undefined);
});

test('mirror every form across the board without another occupancy or full strength kill', () => {
  for (let type = 0; type <= 12; type++) {
    const g = battle('mirror');
    const id = cell(10, 4);
    assert.ok(g.plant(id));
    if (type) assert.ok(g.upgrade(id, type));
    assert.equal(g.plants.size, 1);
    const t = g.garden.mirrors.get(cell(7, 6));
    assert.equal(t.type, type);
    const e = mob(g);
    if (type === 4) g.enterTile(e, cell(7, 5));
    else g.fire(t, 0);
    if (type === 3) g.blast(e, g.shells[0]);
    assert.ok(e.life > 0 && e.life < e.hp, 'form ' + type);
    if (type === 11) assert.equal(e.life, 80);
    assert.equal(g.garden.scores.mirror.count, 1);
  }
});

test('reflected pollen is weaker and extends timed Garden effects without stacking', () => {
  const g = battle('mirror');
  const id = cell(10, 4);
  g.plant(id);
  g.upgrade(id, 8);
  const e = mob(g, 6, 6);
  const real = g.plants.get(id);
  g.strike(e, 10, 1);
  assert.equal(e.life, 100 - 10 * (1 + real.pollen * 0.2));
  assert.equal(real.record.damage, 0);
  const fx = g.garden.fx;
  fx.apply(e, 'marked', { duration: 2, bonus: 0.25 });
  fx.tick(1 + real.linger * 0.2);
  assert.equal(fx.get(e, 'marked').duration, 1);
  e.x = 8;
  assert.equal(g.flowerAt(e), real);
  fx.tick(1.5);
  assert.equal(fx.get(e, 'marked'), undefined);
});

function visit(kind) {
  const d = setup('Living Ecosystem');
  d.set('entrances', 2);
  const g = new Run(d.build());
  const visits = g.garden.spirits;
  visits.deck = [kind];
  g.start();
  const e = mob(g);
  const far = mob(g, 14);
  far.door = 1;
  const decoy = mob(g, 8, 5, 1);
  decoy.decoy = true;
  visits.tick(g.garden);
  const [spirit] = visits.visitors;
  assert.ok(spirit.warning);
  Object.assign(e, { x: spirit.home.x - 1.15, y: spirit.home.y });
  Object.assign(far, { x: spirit.home.x + 1.15, y: spirit.home.y });
  Object.assign(decoy, spirit.home);
  g.elapsed = spirit.starts;
  return { g, visits, spirit, e, far, decoy, fx: g.garden.fx };
}

test('Grave Robber gathers on dry ground from both entrances, primes the weakest from each, then steals again', () => {
  const { g, visits, e, far, decoy, fx } = visit(0);
  const other = mob(g, e.x, e.y, 120);
  const remote = mob(g, 17 - e.x, 10 - e.y);
  fx.apply(remote, 'bleeding', { duration: 2, damage: 1 });
  fx.apply(other, 'marked', { duration: 4, bonus: 0.25 });
  fx.apply(far, 'chilled', { duration: 2, slow: 0.4 });
  fx.apply(far, 'frightened');
  fx.apply(e, 'soulbound', { duration: 5, fraction: 0.3 });
  visits.tick(g.garden);
  assert.ok(fx.get(remote, 'bleeding'));
  assert.equal(fx.get(other, 'marked'), undefined);
  assert.equal(fx.get(far, 'chilled'), undefined);
  assert.ok(fx.get(far, 'frightened'));
  assert.ok(fx.get(e, 'soulbound'));
  g.elapsed += 1;
  visits.tick(g.garden);
  for (const target of [e, far]) {
    assert.ok(fx.get(target, 'marked'));
    assert.ok(fx.get(target, 'chilled'));
    assert.ok(fx.get(target, 'volatile'));
  }
  for (const target of [other, decoy]) assert.equal(fx.get(target, 'volatile'), undefined);
  g.strike(e, 500, 1);
  assert.ok(other.life < 120);
  assert.equal(far.life, 100);
  g.elapsed += 4;
  visits.tick(g.garden);
  assert.equal(fx.get(far, 'marked'), undefined);
  g.elapsed++;
  visits.tick(g.garden);
  assert.ok(fx.get(other, 'volatile'));
});

test('Dream Bat changes only local towers and each local enemy retreats only once', () => {
  const { g, visits, e, far, decoy, fx } = visit(1);
  const t = { x: e.x, y: e.y };
  const outside = mob(g, 16, 9);
  assert.equal(g.haste(t), 0);
  visits.tick(g.garden);
  assert.equal(g.haste(t), -0.4);
  assert.equal(g.haste({ ...t, thorns: true }), 0);
  assert.equal(g.haste(outside), 0);
  g.elapsed += 3;
  visits.tick(g.garden);
  assert.equal(g.haste(t), 0.4);
  assert.equal(fx.travel(outside, 1), 1);
  assert.equal(fx.travel(decoy, 1), 1);
  for (const target of [e, far]) assert.equal(fx.travel(target, 3), -2);
  g.elapsed += 4;
  visits.tick(g.garden);
  assert.equal(g.haste(t), -0.4);
  const newcomer = mob(g, e.x, e.y);
  g.elapsed += 3;
  visits.tick(g.garden);
  assert.equal(fx.travel(e, 1), 1);
  assert.equal(fx.travel(newcomer, 1), -1);
  assert.equal(fx.travel(outside, 1), -1);
  g.garden.finish();
  assert.equal(g.haste(t), 0);
  assert.equal(g.garden.recap[0].info, '4 retreated');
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

test('newcomers get a dose and only local kills renew the spores', () => {
  const { g, visits, e, decoy } = visit(2);
  assert.equal(e.poisonTime, 0);
  visits.tick(g.garden);
  assert.equal(e.poisonTime, 3);
  assert.equal(decoy.poisonTime, 0);
  g.elapsed += 8;
  const newcomer = mob(g, e.x, e.y, 3);
  visits.tick(g.garden);
  assert.equal(newcomer.poisonTime, 3);
  assert.ok(newcomer.venom * 3 < newcomer.hp);
  newcomer.poisonTime = 0;
  for (const x of [e.x, e.x, 17, e.x]) {
    const target = mob(g, x, e.y);
    visits.tick(g.garden);
    assert.equal(newcomer.poisonTime, 0);
    g.strike(target, 150, 1);
  }
  visits.tick(g.garden);
  assert.equal(newcomer.poisonTime, 3);
});

test('Moon Weaver links nearby survivors, doubles the echo and relaxes it again', () => {
  const { g, visits, e, far, decoy, fx, spirit } = visit(3);
  for (const expected of [91, 73, 64]) {
    visits.tick(g.garden);
    g.strike(e, 30, 1);
    assert.equal(far.life, expected);
    assert.equal(fx.get(decoy, 'soulbound'), undefined);
    g.elapsed += 3;
  }
  assert.equal(e.life, 10);
  assert.equal(spirit.record.damage, 36);
  far.x = 16;
  visits.tick(g.garden);
  assert.equal(fx.get(far, 'soulbound'), undefined);
  g.strike(e, 3, 1);
  assert.equal(far.life, 64);
});

test('Last Wishes passes Frost across a border and keeps the Mushroom’s poison local', () => {
  const g = new Run(setup().build());
  g.garden.choices = Garden.cards;
  g.garden.choose('wake');
  const id = cell(7, 4);
  g.plant(id);
  g.upgrade(id, 6);
  const v = g.garden.spirits;
  v.deck = [2];
  g.start();
  g.elapsed = v.visitors[0].starts;
  v.tick(g.garden);
  g.elapsed += 9;
  g.spawned = 1;
  const target = mob(g);
  v.tick(g.garden);
  g.elapsed += 1;
  g.spawned = 2;
  const far = mob(g, 15);
  v.tick(g.garden);
  g.fire(g.plants.get(id), 0);
  assert.ok(target.slowTime && target.poisonTime);
  assert.equal(far.slowTime + far.poisonTime, 0);
  g.strike(target, 100, 1);
  assert.equal(far.slowTime, target.slowTime);
  assert.equal(far.poisonTime, 0);
  assert.equal(g.garden.scores.wake.count, 1);
});

test('mushrooms poison only on reached ground and dormant traces have no magic', () => {
  const { g, visits, spirit, e, far } = visit(2);
  Object.assign(e, spirit.home);
  Object.assign(far, { x: e.x < 9 ? 17 : 0, y: 5 });
  visits.tick(g.garden);
  assert.ok(e.poisonTime > 0);
  assert.equal(far.poisonTime, 0);
  g.elapsed += 6;
  visits.tick(g.garden);
  assert.equal(visits.owner(e), spirit);
  g.garden.finish();
  assert.equal(visits.owner(e), undefined);
  assert.equal(e.poisonTime, 0);
  assert.equal(visits.traces.length, 1);
  assert.equal(visits.traces[0].kind, 2);
  g.elapsed = 0;
  visits.start(() => 0, g);
  assert.equal(visits.owner(e), undefined);
  assert.equal(visits.traces.length, 1);
  g.elapsed = 7;
  visits.tick(g.garden);
  assert.equal(visits.traces.length, 0);
});
