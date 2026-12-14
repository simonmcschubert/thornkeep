const test = require('node:test');
const assert = require('node:assert/strict');
const Effects = require('../src/effects.js');
const { Run } = require('../src/game.js');

// Exercise the combat hooks in isolation. Leave the live Run and its rules alone.
function battle(...positions) {
  const enemies = positions.map((x) => ({ x, y: 1, life: 100, walked: x, resist: {} }));
  const fx = new Effects.State({
    enemies,
    strike(e, amount, type = 0) {
      if (e.life <= 0) return;
      const removed = Math.min(e.life, amount * fx.multiplier(e, type));
      e.life -= removed;
      fx.damaged(e, removed);
      if (e.life <= 0) fx.death(e);
    },
  });
  return [fx, ...enemies];
}

test('the catalogue has eleven distinct effects and rejects incomplete damage options', () => {
  assert.equal(Effects.list.length, 11);
  assert.equal(new Set(Effects.list.map((e) => e.id)).size, 11);
  const [fx, a] = battle(1);
  assert.throws(() => fx.apply(a, 'bleeding', { duration: 1 }), /damage/);
  assert.throws(() => fx.apply(a, 'unknown'), /Unknown/);
  assert.equal(fx.apply(a, 'volatile', { duration: 0, radius: 2, damage: 30 }), false);
  assert.equal(fx.get(a, 'volatile'), undefined);
});

test('a tower and another source use the same poison and chill timers in real combat', () => {
  const run = new Run();
  run.start();
  run.spawn(run.wave.wave[0]);
  const e = run.enemies[0];
  const fx = new Effects.State(run);
  const record = { damage: 0, kills: 0, chill: 0 };
  fx.apply(e, 'poisoned', { duration: 1, damage: 6, record });
  fx.apply(e, 'poisoned', { duration: 2, damage: 3 });
  fx.apply(e, 'chilled', { duration: 0.5, slow: 0.5, record });
  fx.apply(e, 'chilled', { duration: 1, slow: 0.25 });
  run.move(e, 1);
  fx.tick(1);
  assert.equal(e.walked, e.speed / 2);
  assert.equal(fx.get(e, 'chilled'), undefined);
  assert.equal(fx.get(e, 'poisoned').duration, 1);
  assert.deepEqual(record, { damage: 6, kills: 0, chill: 1 });
});

test('bleeding counts actual movement including retreat, never time at rest', () => {
  const [fx, a] = battle(3);
  fx.apply(a, 'bleeding', { duration: 3, damage: 4 });
  fx.apply(a, 'frightened');
  for (const step of [0, 0.75, 1.25, 0.5]) {
    const travel = fx.travel(a, step);
    a.walked += travel;
    fx.moved(a, travel);
    fx.tick(0.5);
  }
  assert.equal(a.walked, 1.5);
  assert.equal(a.life, 90);
  assert.equal(fx.apply(a, 'frightened'), false);
  fx.tick(1);
  fx.moved(a, 1);
  assert.equal(a.life, 90);
});

test('haunted passes remaining effects once to the nearest survivor before a volatile blast', () => {
  const [fx, a, far, near, other] = battle(2, 6, 2.5, 3);
  fx.apply(a, 'haunted', { duration: 5 });
  fx.apply(a, 'bleeding', { duration: 3, damage: 4 });
  fx.apply(a, 'volatile', { duration: 3, radius: 1, damage: 20 });
  fx.tick(1);
  fx.run.strike(a, 100);
  assert.equal(fx.get(near, 'haunted'), undefined);
  assert.equal(fx.get(near, 'bleeding').duration, 2);
  assert.equal(fx.get(other, 'bleeding'), undefined);
  assert.deepEqual([far.life, near.life, other.life], [100, 80, 80]);
  fx.moved(near, 1);
  assert.equal(near.life, 76);
  fx.run.strike(near, 100);
  assert.equal(other.life, 60);
  assert.equal(fx.get(other, 'volatile'), undefined);
});

test('haunted carries existing tower effects and keeps the original damage credit', () => {
  const run = new Run();
  run.start();
  run.spawn(run.wave.wave[0]);
  run.spawn(run.wave.wave[1]);
  const [a, b] = run.enemies;
  const fx = new Effects.State(run);
  const record = { damage: 0, kills: 0, chill: 0 };
  Object.assign(a, { venom: 4, poisonTime: 1.5, poisonRecord: record, slow: 0.4, slowTime: 0.5 });
  fx.apply(a, 'haunted', { duration: 2 });
  fx.apply(a, 'bleeding', { duration: 2, damage: 8, record });
  run.strike(a, a.life, 0);
  fx.death(a);
  assert.equal(fx.get(b, 'chilled').duration, 0.5);
  assert.equal(fx.get(b, 'poisoned').duration, 1.5);
  run.move(b, 0.5);
  fx.moved(b, b.walked);
  assert.ok(Math.abs(record.damage - (2 + 8 * b.walked)) < 1e-9);
});

test('multiple overlapping trails do not add up, and the last fraction of a second counts', () => {
  const [fx, a, b, follower] = battle(2, 2, 2);
  for (const e of [a, b]) {
    fx.apply(e, 'burning', { duration: 1, trail: 0.75, damage: 8 });
    fx.moved(e, 0.1);
  }
  a.x = b.x = 3;
  fx.tick(0.5);
  fx.tick(0.5);
  assert.equal(follower.life, 94);
  assert.equal(fx.trails.size, 0);
});

test('charge discharges once per pair and leaves an unmatched enemy charged', () => {
  const [fx, a, b, c] = battle(1, 3, 5);
  for (const e of [a, b, c]) fx.apply(e, 'charged', { duration: 3, radius: 1, damage: 12 });
  fx.tick(0.1);
  assert.equal(a.life, 100);
  b.x = 2;
  fx.tick(0.1);
  fx.tick(0.1);
  assert.deepEqual([a.life, b.life, c.life], [88, 88, 100]);
  assert.ok(fx.get(c, 'charged'));
});

test('mark and curse expire independently without changing resistance or reflecting shared damage', () => {
  const [fx, a, b] = battle(1, 2);
  a.resist = Object.freeze({ 3: 0.5 });
  fx.apply(a, 'cursed', { duration: 1 });
  fx.apply(a, 'marked', { duration: 2, bonus: 0.5 });
  for (const e of [a, b]) fx.apply(e, 'soulbound', { duration: 5, fraction: 0.5 });
  fx.run.strike(a, 20, 3);
  assert.deepEqual([a.life, b.life], [70, 85]);
  fx.tick(1);
  assert.equal(fx.multiplier(a, 3), 0.75);
  fx.tick(1);
  assert.equal(fx.multiplier(a, 3), 0.5);
  fx.run.strike(a, 1000, 3);
  assert.equal(b.life, 50);
});
