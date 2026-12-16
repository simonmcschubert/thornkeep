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

const { Report, position } = require('../src/statistics.js');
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
  assert.equal(report.rows.length, 2);
  assert.ok(report.rows[0].damage >= report.rows[1].damage);
  assert.notDeepEqual(position(report.rows[0]), position(report.rows[1]));
  report.switchTo(false, false, true);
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
  assert.ok(next.canPin(g));
  next.choose(old);
  assert.equal(next.canPin(g), false);
  assert.match(next.context(old), /Sold after wave 1/);
  assert.equal(next.places.length, 2);
  next.switchTo(false, false);
  assert.equal(next.selected, undefined);
});

test('Buds stay in one trailing row, outside individual ranks, highlights and bar scale', () => {
  const [g, a, b, bud, other] = battle(1, 1, 0, 0);
  assert.ok(g.upgrade(a.id, 1, 2));
  Object.assign(a.record, { damage: 100, targets: 3, kills: 1 });
  Object.assign(b.record, { damage: 90, targets: 6, kills: 2 });
  for (const t of [bud, other]) Object.assign(t.record, { damage: 200, targets: 20, kills: 10 });
  g.statistics.finish(g);
  const s = new Report(g);
  assert.equal(s.max, 100);
  assert.equal(s.barWidth(s.rows[1]), 0.9);
  assert.equal(s.selected.serial, a.serial);
  assert.match(s.heading(s.selected), /Heavy/);
  assert.match(s.description(), /Column 8, row 5/);
  assert.deepEqual(s.highlights.map((h) => h.row.serial), [a.serial, b.serial, b.serial]);
  s.order('value');
  assert.equal(s.rows[0].serial, b.serial);
  assert.equal(s.rows.length, 3);
  assert.equal(s.rows[2].damage, 400);
  s.order('value');
  assert.equal(s.rows[0].serial, a.serial);
  assert.equal(s.rows[2].type, 0);
  s.switchTo(false, false, true);
  assert.equal(s.rows.length, 2);
  assert.equal(s.rows[0].damage, 190);
  assert.equal(s.highlights[0].row.serial, a.serial);
  s.choose(s.highlights[1].row);
  assert.equal(s.selected.serial, b.serial);
  assert.ok(s.rows.includes(s.selected));
  s.switchTo(false, false, false);
  assert.equal(s.rows.length, 3);
  const pinned = new Report(g, other.serial);
  assert.ok(pinned.rows.includes(pinned.selected));
  assert.equal(pinned.selected.serial, other.serial);
});

test('one Bud and a whole wall both start collapsed, without a damage leader', () => {
  for (const forms of [[0], [0, 0, 0]]) {
    const [g, first] = battle(...forms);
    first.record.damage = 10;
    g.statistics.finish(g);
    const s = new Report(g);
    assert.equal(s.rows.length, 1);
    assert.equal(s.highlights.length, 0);
    assert.equal(s.selected, undefined);
    s.choose(s.rows[0]);
    assert.equal(s.rows.length, forms.length + 1);
    s.choose(s.rows[0]);
    assert.equal(s.rows.length, 1);
  }
});

test('placement advice distinguishes missed paths, unreached stretches and limited prey', () => {
  const [g, guard, flytrap, frost] = battle(1, 11, 6);
  Object.assign(frost.record, { targets: 2, chill: 1.5 });
  g.paths = [[cell(0, 0), cell(1, 0)]];
  g.statistics.finish(g);
  const s = new Report(g, guard.serial);
  assert.match(s.advice, /No path tiles/);
  assert.match(s.highlights[0].label, /2 towers/);
  g.statistics.paths = [[cell(7, 5)]];
  assert.match(s.advice, /No gold dots/);
  s.choose(s.highlights[0].row);
  assert.equal(s.selected.serial, flytrap.serial);
  assert.match(s.advice, /mites and runners/);
  s.choose(s.highlights[0].row);
  assert.equal(s.selected.serial, guard.serial);
  s.choose(s.rows.find((r) => r.serial === frost.serial));
  assert.match(s.subtitle(s.selected), /1.5s slowed/);
  assert.match(s.advice, /Mortar/);
});
