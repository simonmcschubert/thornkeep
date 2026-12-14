const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Run, cell, Garden } = require('../src/game.js');

function finish(g) {
  while (g.phase === 'fight') g.tick();
}

test('completed reports survive planning, active waves, sales, undo and replanting', () => {
  const g = new Run();
  const id = cell(10, 4);
  g.plant(id);
  g.upgrade(id, 1);
  g.start();
  assert.equal(g.statistics.wave, 0);
  finish(g);
  const first = g.statistics.last[0];
  assert.equal(first.spent, 30);
  assert.ok(first.damage > 0);
  assert.equal(first.kills, g.map.waves[0].wave.length);
  assert.equal(first.targets, first.kills);
  g.upgrade(id, 1);
  g.sell(id);
  g.undo();
  g.start();
  g.tick();
  assert.equal(g.statistics.wave, 1);
  assert.equal(g.statistics.last[0].spent, 30);
  finish(g);
  const total = [...g.statistics.totals.values()][0];
  assert.equal(total.investment, 30 + 50);
  assert.equal(total.damage, first.damage + g.statistics.last[0].damage);
  assert.equal(total.history.length, 2);
  assert.equal(first.spent, 30);
  g.sell(id);
  g.plant(id);
  g.start();
  finish(g);
  assert.equal(g.statistics.totals.size, 2);
  assert.equal(g.statistics.last.length, 1);
  assert.equal(total.history.length, 2);
});

const { Report } = require('../src/statistics.js');
const { Setup } = require('../src/custom.js');

function battle(...forms) {
  const g = new Run(5);
  g.gold = 500;
  const plants = forms.map((type, i) => {
    const id = cell(7 + i, 4);
    assert.ok(g.plant(id));
    if (type) assert.ok(g.upgrade(id, type));
    return g.plants.get(id);
  });
  assert.ok(g.start());
  return [g, ...plants];
}

function foe(g, life, resist = {}) {
  g.spawn(g.wave.wave[0]);
  return Object.assign(g.enemies.at(-1), { x: 8, y: 5, hp: life, life, resist, key: 'a' });
}

test('resistance, overkill, delayed Mortar impact and Bloom chains each credit their owner once', () => {
  const [g, mortar, bloom] = battle(3, 7);
  const target = foe(g, 50, { 3: 0.5 });
  g.fire(mortar, 0);
  assert.equal(mortar.record.damage, 0);
  g.blast(g.shells[0], g.shells[0]);
  assert.equal(mortar.record.damage, 31);
  foe(g, 10);
  g.strike(target, 100, 3, mortar.record);
  assert.deepEqual([mortar.record.damage, mortar.record.kills], [50, 1]);
  assert.deepEqual([bloom.record.damage, bloom.record.kills], [10, 1]);
});

test('Venom retains poison credit through ticks, another tower cashing it in and overkill', () => {
  const [g, a, b] = battle(5, 5);
  const target = foe(g, 32);
  g.fire(a, 0);
  g.move(target, 1);
  assert.equal(a.record.damage, 15);
  Object.assign(target, { x: 8, y: 5 });
  g.fire(b, 0);
  assert.deepEqual([a.record.damage, a.record.kills], [32, 1]);
  assert.deepEqual([b.record.damage, b.record.kills], [0, 0]);
});

test('pollen credits only extra health removed after resistance, without double counting or overkill', () => {
  const [g, left, frost, right] = battle(8, 6, 8);
  assert.ok(g.upgrade(right.id, 8));
  const e = foe(g, 5, { 6: 0.5 });
  g.fire(frost, 0);
  assert.equal(frost.record.damage, 4);
  assert.equal(frost.record.kills, 1);
  assert.equal(left.record.damage, 0);
  assert.equal(right.record.assisted, 1);
  assert.equal(right.record.damage, 1);
  const other = foe(g, 100);
  g.fire(right, 0);
  assert.equal(right.record.damage, 1 + right.damage);
  g.directHit(frost, other, 100);
  assert.equal(right.record.assisted, 1);
  assert.equal(right.record.damage + frost.record.damage, 105);
  g.statistics.finish(g);
  const report = new Report(g);
  assert.match(report.context(g.statistics.last[2]), /1 from pollen/);
  assert.equal(g.statistics.totals.get(right.serial).assisted, 1);
});

test('slow time goes to the active Frost tower', () => {
  const [g, frost] = battle(6);
  const e = foe(g, 500);
  g.fire(frost, 0);
  g.move(e, 0.5);
  assert.equal(frost.record.chill, 0.5);
  assert.equal(frost.record.targets, 1);
});

test('reflections contribute to the mutation recap separately from the paid plant', () => {
  const setup = new Setup();
  setup.set('seed', 0);
  setup.preset('Maze Builder');
  setup.mode('Mutations');
  const g = new Run(setup.build());
  g.garden.choices = Garden.cards;
  g.garden.choose('mirror');
  const id = cell(10, 4);
  g.start();
  assert.ok(g.plant(id));
  assert.ok(g.upgrade(id, 1));
  const guard = g.plants.get(id);
  const target = foe(g, 50);
  g.fire(g.garden.mirrors.get(cell(7, 6)), 0);
  assert.equal(guard.record.damage, 0);
  assert.ok(g.garden.scores.mirror.damage > 0);
  g.fire(guard, 0);
  assert.equal(guard.record.damage, guard.damage);
  assert.ok(target.life < 50 - guard.damage);
});

test('expand, sort, compare and locate individual placements across a sale and rebuild', () => {
  const [g, a, b] = battle(1, 1);
  g.fire(a, 0);
  finish(g);
  const report = new Report(g);
  const [group] = report.rows;
  assert.equal(group.members.length, 2);
  assert.equal(group.value, group.damage / 60);
  report.choose(group);
  assert.equal(report.rows.length, 3);
  report.order('damage');
  assert.ok(report.rows[1].damage <= report.rows[2].damage);
  report.choose(report.rows[2]);
  report.switchTo(false, true);
  assert.ok(report.places.includes(report.selected));
  assert.ok(report.max >= report.selected.damage);
  const paths = g.statistics.paths;
  assert.ok(g.sell(b.id));
  assert.ok(g.plant(b.id));
  assert.equal(g.statistics.paths, paths);
  assert.ok(g.start());
  finish(g);
  const next = new Report(g, a.serial);
  next.switchTo(true, true);
  assert.equal(next.places.length, 2);
  const old = g.statistics.totals.get(b.serial);
  assert.ok(next.retired(old));
  next.choose(old);
  assert.match(next.context(old), /Sold after wave 1/);
  assert.equal(next.places.length, 2);
  next.switchTo(false, false);
  assert.equal(next.selected, undefined);
});
