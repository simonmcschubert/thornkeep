const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const Thornkeep = require('../src/game.js');

const createForest = vm.runInNewContext(
  fs.readFileSync(require.resolve('../src/apparitions.js'), 'utf8') + '\n' +
    fs.readFileSync(require.resolve('../src/forest.js'), 'utf8') + '\ncreateForest',
  { Thornkeep }
);

function scene(map = 0) {
  const stamps = [];
  const brush = new Proxy(
    { stamp: (frame, x, y, w, h, flip) => stamps.push({ frame, x, y, w, h, flip }) },
    { get: (obj, prop) => obj[prop] || (() => {}) }
  );
  const forest = createForest(brush, brush, brush);
  const run = new Thornkeep.Run(map);
  run.start();
  function spawn(key, index = 0) {
    return run.spawn({ ...Thornkeep.species[key], key, index, door: 0, resist: {} });
  }
  function draw(fraction = 1, now = 0) {
    stamps.length = 0;
    forest.frame(run, now, 0, fraction);
    return stamps.filter((s) => s.frame < 320 || s.frame >= 368);
  }
  return { run, spawn, draw, stamps };
}

test('the renderer samples between ticks without moving the target or walking in place', () => {
  const { run, spawn, draw } = scene();
  const runner = spawn('r');
  run.move(runner, Thornkeep.step);
  const start = draw()[0];
  run.move(runner, Thornkeep.step);
  const x = runner.x;
  const half = draw(0.5)[0];
  const end = draw()[0];
  assert.ok(start.x < half.x && half.x < end.x);
  assert.ok(Math.abs(half.x - (start.x + end.x) / 2) < 1e-8);
  assert.equal(runner.x, x);
  assert.notEqual(start.frame, end.frame);
  run.pause();
  assert.deepEqual(draw(0.5, 10)[0], half);
  run.pause();
  runner.rest = 0.6;
  run.move(runner, Thornkeep.step);
  assert.deepEqual(draw(1, 23)[0], end);
});

test('each family uses its own animation row and keeps the original lane direction', () => {
  const { run, spawn, draw } = scene(1);
  for (const key of Object.keys(Thornkeep.species)) {
    const e = spawn(key);
    run.move(e, Thornkeep.step);
    const [image] = draw();
    assert.equal(image.flip, true, key);
    assert.equal(Math.floor(image.frame / 16), e.sprite - 16, key);
    assert.ok(Number.isFinite(image.x + image.y), key);
    run.enemies.length = 0;
  }
});

test('all twenty creatures turn onto vertical paths without restarting their stride', () => {
  for (const [map, offset] of [
    [0, 0],
    [1, 8],
  ]) {
    const { run, spawn, draw } = scene(map);
    for (const key of Object.keys(Thornkeep.species)) {
      const e = spawn(key);
      const row = e.sprite - 16;
      const bend = e.path.findIndex((id, i) => Thornkeep.y(id) !== Thornkeep.y(e.path[i + 1]));
      assert.ok(bend > 0);
      e.walked = e.traveled = bend - 0.001;
      run.move(e, Thornkeep.step);
      const pose = draw()[0];
      const span = Thornkeep.enemy.stride[row];
      const cycle = span ? e.traveled / span : e.age * (key === 'f' ? 7 : 4);
      assert.equal(pose.frame, 368 + row * 16 + offset + (Math.floor(cycle * 8) % 8), key);
      assert.equal(pose.flip, false);
      assert.ok(pose.w > 0 && pose.h > 0);
      run.enemies.length = 0;
    }
  }
});

test('slower travel gives the same pose at the same distance, including after a reroute', () => {
  const { run, spawn, draw } = scene();
  const normal = spawn('a'),
    chilled = spawn('a');
  chilled.slow = 0.5;
  chilled.slowTime = 3;
  run.move(normal, 0.4);
  run.move(chilled, 0.8);
  const [a, b] = draw();
  assert.deepEqual(a, b);
  assert.equal(run.plant(Thornkeep.cell(3, 9)), true);
  assert.deepEqual(draw(), [a, b]);
});

test('toads leave the ground on a leap, newly hatched flies never sample the previous row', () => {
  const { run, spawn, draw, stamps } = scene();
  const toad = spawn('t');
  const grounded = draw()[0];
  toad.leap = 0.18;
  const airborne = draw()[0];
  assert.ok(airborne.y < grounded.y - 20);
  assert.ok(stamps.some((s) => s.frame === 321 && s.y > grounded.y));
  run.summon(toad, 'f', 1.8, undefined, 0);
  const [, fly] = draw(0);
  assert.equal(fly.frame, 4 * 16);
});

test('a swarm costs one atlas draw per fly and a fixed amount of scenery', () => {
  const { spawn, draw, stamps } = scene();
  draw();
  const scenery = stamps.length;
  for (let i = 0; i < Thornkeep.enemy.swarmSize; i++) spawn('f', i);
  assert.equal(draw().length, Thornkeep.enemy.swarmSize);
  assert.equal(stamps.length, scenery + Thornkeep.enemy.swarmSize);
  assert.ok(stamps.every(({ frame }) => frame >= 0 && frame <= 366));
});

test('the terrain grows beneath the trail, pauses, then fades during the next wave', () => {
  const events = [], actors = [];
  const brush = new Proxy({
    spread(kind, buffer) { events.push({ kind, area: new Uint8Array(buffer).reduce((a, b) => a + b, 0) }); },
    overlay() { events.push('trail'); },
    apparition(id, x, y, size, angle) { actors.push({ id, x, y, size, angle }); },
  }, { get: (obj, prop) => obj[prop] || (() => {}) });
  const forest = createForest(brush, brush, brush);
  const run = new Thornkeep.Run(0, undefined, Thornkeep.normal, 'living-map');
  function paint() {
    events.length = actors.length = 0;
    forest.paint(run, -1, -1);
    forest.frame(run, run.elapsed, 0);
    assert.equal(events.at(-1), 'trail');
    return events[0];
  }
  run.start();
  while (run.elapsed < 2) run.tick();
  const early = paint();
  assert.equal(early.kind, 2);
  assert.equal(forest.needsPaint(run), false);
  assert.ok(actors.every((a) => a.size < 80));
  assert.deepEqual(actors.map((a) => a.id), [2, 6, 10]);
  const pose = actors.slice();
  run.pause();
  run.tick();
  assert.deepEqual(paint(), early);
  assert.deepEqual(actors, pose);
  run.pause();
  while (run.elapsed < 10) run.tick();
  assert.ok(forest.needsPaint(run));
  assert.ok(paint().area > early.area * 2);
  while (run.active) run.tick();
  const after = paint();
  assert.equal(after.kind, 2);
  assert.equal(actors.length, 0);
  run.start();
  while (run.elapsed < 3) run.tick();
  assert.ok(paint().area < after.area);
  assert.deepEqual(events.map((e) => e.kind), [2, 3, undefined]);
  while (run.elapsed < 6.1) run.tick();
  assert.equal(paint().kind, 3);
  assert.equal(events.length, 2);
});

test('both spirits take root off the build grid or on obstacles, away from ports', () => {
  const { Setup } = require('../src/custom.js');
  const custom = new Setup();
  custom.mode('Living Ecosystem');
  custom.set('entrances', 4);
  custom.set('seed', 2739);
  const crowded = custom.build();
  custom.set('seed', 3942); // The near bank used to swallow the last guest before arrival.
  for (const map of [...Thornkeep.maps.keys(), crowded, custom.build()]) {
    const run = new Thornkeep.Run(map, undefined, Thornkeep.normal, 'living-map');
    run.waveIndex = run.map.waves.length - 1;
    run.start();
    const visits = run.garden.spirits;
    run.elapsed = 6;
    visits.tick(run.garden);
    assert.equal(visits.visitors.length, 2);
    const [a, b] = visits.visitors.map((s) => s.home);
    assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= 7);
    for (const s of visits.visitors) {
      const { x, y } = s.home;
      assert.equal(visits.owner(s.home), s, run.map.name);
      assert.ok(x < 0 || x >= 18 || !run.map.build.includes(Thornkeep.cell(x, y)));
      for (const id of [run.map.gate, ...run.map.entrances])
        assert.ok(Math.hypot(x - Thornkeep.x(id), y - Thornkeep.y(id)) >= 1.8);
    }
  }
});

test('hover reuses identical paving but reroutes, entrance highlights and combat repaint it', () => {
  let draws = 0;
  const layer = (methods) => new Proxy(methods, { get: (obj, prop) => obj[prop] || (() => {}) });
  const ink = layer({ clear: () => draws++ });
  const forest = createForest(layer({}), layer({}), ink);
  const run = new Thornkeep.Run(0);
  const paint = (id = -1) => forest.paint(run, id, -1);
  const offRoute = run.map.build.find((id) => run.previews.get(id) === run.paths);
  const onRoute = run.paths[0].find((id) => run.previews.get(id) && run.previews.get(id) !== run.paths);
  paint();
  paint(offRoute);
  assert.equal(draws, 1);
  paint(onRoute);
  assert.equal(draws, 2);
  paint();
  paint(run.map.entrances[0]);
  paint();
  assert.equal(draws, 5);
  run.start();
  paint();
  assert.equal(draws, 6);
  forest.invalidateTrail();
  paint();
  assert.equal(draws, 7);
});

test('planning plots share the trail until planting, heat view or a change of phase', () => {
  const plots = [];
  const layer = (name) =>
    new Proxy(
      { stamp: (frame, x, y) => frame === 320 && plots.push([name, x, y]) },
      { get: (obj, prop) => obj[prop] || (() => {}) }
    );
  const forest = createForest(layer('board'), layer('live'), layer('trail'));
  const run = new Thornkeep.Run(0);
  const id = run.map.build.find((cell) => run.previews.get(cell) === run.paths);
  function paint(hover = -1) {
    plots.length = 0;
    forest.paint(run, hover, -1);
    return plots.map(([name]) => name);
  }
  const expected = (name) => [...run.previews.values()].filter(Boolean).map(() => name);
  assert.deepEqual(paint(), expected('trail'));
  assert.deepEqual(paint(id), []);
  assert.equal(run.plant(id), true);
  assert.deepEqual(paint(), expected('trail'));
  const [a, b] = forest.center(id);
  assert.ok(!plots.some(([, x, y]) => a === x && b === y));
  run.planner.open('heat');
  assert.deepEqual(paint(), expected('board'));
  run.planner.open('');
  assert.deepEqual(paint(), expected('trail'));
  run.start();
  assert.deepEqual(paint(), []);
  run.pause();
  assert.deepEqual(paint(), expected('trail'));
});

test('changing landscape refreshes the same route and air frame while keeping the simulation intact', () => {
  const layer = (methods) => new Proxy(methods, { get: (obj, prop) => obj[prop] || (() => {}) });
  let paints = 0,
    frames = 0;
  const path = new Set(),
    tiles = new Set(),
    air = new Set();
  const forest = createForest(
    layer({ sprite: (id) => tiles.add(id) }),
    layer({}),
    layer({ terrain: (id) => path.add(id), clear: () => paints++ }),
    layer({ stamp: (id) => air.add(id), clear: () => frames++ })
  );
  const run = new Thornkeep.Run(3);
  run.start();
  const routes = run.paths;
  function check(name, paving, burrow, nest, light, count) {
    assert.equal(forest.landscape.id, name);
    path.clear();
    tiles.clear();
    air.clear();
    for (let i = 0; i < 2; i++) {
      forest.paint(run, -1, -1);
      forest.ambience(0, run);
    }
    assert.equal(paints, count);
    assert.equal(frames, count);
    assert.ok(path.has(paving));
    assert.ok(tiles.has(burrow) && tiles.has(nest));
    assert.ok(air.has(light));
    assert.equal(air.has(327), name === 'terrace');
    assert.equal(air.has(326), name !== 'eclipse');
    assert.equal(run.paths, routes);
    assert.equal(run.phase, 'fight');
  }
  check('moonveil', 7, 87, 88, 323, 1);
  forest.setLandscape('terrace');
  check('terrace', 4, 78, 79, 322, 2);
  forest.setLandscape('eclipse');
  check('eclipse', 11, 95, 96, 322, 3);
  forest.setLandscape('unknown');
  check('moonveil', 7, 87, 88, 323, 4);
});

test('planning shows the moon, prospective ring and reflected tower without building them', () => {
  const sprites = [];
  const brush = new Proxy(
    { sprite: (id, x, y, size, flip) => sprites.push({ id, x, y, flip }) },
    { get: (obj, prop) => obj[prop] || (() => {}) }
  );
  const forest = createForest(brush, brush, brush);
  const run = new Thornkeep.Run(0, undefined, undefined, 'mutation');
  for (const id of ['moon', 'ring', 'mirror']) {
    run.garden.choices = Thornkeep.Garden.cards;
    run.garden.choose(id);
  }
  assert.ok(run.plant(Thornkeep.cell(2, 1)));
  forest.paint(run, Thornkeep.cell(4, 1), -1);
  assert.ok(sprites.some((s) => s.id === 60));
  const [u, v] = forest.center(Thornkeep.cell(3, 1));
  assert.ok(sprites.some((s) => s.id === 62 && s.x === u && s.y === v));
  const [a, b] = forest.center(Thornkeep.cell(13, 9));
  assert.ok(sprites.some((s) => s.id === 0 && s.flip && s.x === a && s.y === b - 8));
  assert.equal(run.plants.size, 1);
  assert.equal(run.garden.rings.length, 0);
});

test('form previews change only the painted plant and keep ranks above the foliage', () => {
  const sprites = [];
  const brush = new Proxy(
    { sprite: (id) => sprites.push(id) },
    { get: (obj, prop) => obj[prop] || (() => {}) }
  );
  const forest = createForest(brush, brush, brush);
  const run = new Thornkeep.Run(0);
  run.gold = 500;
  const back = Thornkeep.cell(2, 1);
  const front = Thornkeep.cell(2, 2);
  run.plant(front);
  run.plant(back);
  const plant = run.plants.get(back);
  const paint = (form) => {
    sprites.length = 0;
    forest.paint(run, -1, back, form);
    return sprites.filter((id) => id < 13 || (id >= 114 && id <= 117));
  };
  assert.deepEqual(paint(2), [2, 0]);
  assert.deepEqual(paint(0), [0, 0]);
  assert.equal(plant.type, 0);
  run.upgrade(back, 1);
  for (let i = 1; i <= 4; i++) {
    run.upgrade(back, 1);
    assert.deepEqual(paint(0), [1, 0, 113 + i]);
  }
  const gold = run.gold;
  assert.deepEqual(paint(6), [1, 0, 117]);
  assert.equal(run.gold, gold);
  assert.deepEqual([...run.plants.keys()], [front, back]);
});

test('casting follows the flower while lightning jumps stay on target', () => {
  const lines = [];
  const brush = new Proxy(
    { line: (points) => lines.push(points) },
    { get: (obj, prop) => obj[prop] || (() => {}) }
  );
  const forest = createForest(brush, brush, brush);
  const run = new Thornkeep.Run(0);
  const id = Thornkeep.cell(3, 5);
  const [x, y] = forest.center(id);
  const cast = (kind, origin) => {
    forest.clear();
    lines.length = 0;
    forest.effect(kind, origin, { x: 6, y: 7 }, 1);
    forest.frame(run, 0, kind === 'thunder' ? 0.06 : 0.02);
    return Array.from(lines[0][0]);
  };
  const spot = { x: 3, y: 5 };
  const thunder = { ...spot, type: 10, level: 2 };
  const [ax, ay] = cast('thunder', thunder);
  assert.equal(ax, x);
  assert.ok(ay < y - 22);
  assert.deepEqual(cast('thunder', spot), [x, y]);
  const [mx, my] = cast('shot', { ...spot, type: 8, level: 2 });
  assert.equal(mx, x);
  assert.ok(my < y);
});

test('chains unfold in real time, pause with combat and let boss sparks outlive the wave', () => {
  const lines = [], flowers = [];
  const brush = new Proxy({
    line: (points, color) => { if (color === '#ffffff') lines.push(points); },
    sprite: (id) => { if (id === 120) flowers.push(id); },
  }, { get: (obj, prop) => obj[prop] || (() => {}) });
  const forest = createForest(brush, brush, brush);
  const g = new Thornkeep.Run();
  const a = { x: 4, y: 3 }, b = { x: 5, y: 3 };
  forest.effect('thunder', a, b, 0);
  forest.effect('thunder', b, a, 1);
  forest.effect('bloom', a, null, 1.5);
  forest.effect('bloom', b, null, 1.5);
  const draw = (motion, dt) => {
    lines.length = flowers.length = 0;
    forest.frame(g, 0, motion, 1, dt);
    return [lines.length, flowers.length];
  };
  assert.deepEqual(draw(0.08, 0.02), [1, 1]);
  assert.deepEqual(draw(0, 1), [1, 1]);
  assert.deepEqual(draw(0.16, 0.04), [2, 2]);
  forest.effect('defeat', b);
  assert.deepEqual(draw(2, 0.5), [0, 0]);
  assert.ok(forest.celebrating);
  draw(0.5, 0.5);
  assert.ok(!forest.celebrating);
});

test('plant, resource and creature portraits have distinct slots on the shipped sheets', () => {
  const frame = vm.runInNewContext(
    fs.readFileSync(require.resolve('../src/canvas.js'), 'utf8') + '\nspriteFrame'
  );
  const plants = Thornkeep.towers.map((t) => t.sprite);
  assert.deepEqual(
    plants,
    Array.from({ length: 13 }, (_, i) => i)
  );
  for (const id of [...plants, 13, 14, 15]) {
    const { sheet, col, row } = frame(id);
    assert.equal(sheet, 'botany');
    assert.equal(row * 4 + col, id);
  }
  Object.values(Thornkeep.species).forEach(({ sprite }, index) => {
    const { sheet, col, row } = frame(sprite);
    assert.equal(sheet, 'motion');
    assert.equal(col, 0);
    assert.equal(row, index);
  });
  for (const [first, count, name] of [[36, 20, 'bosses'], [56, 4, 'spirits'], [60, 9, 'mutations']]) {
    for (let i = 0; i < count; i++) {
      const { sheet, col, row, cols } = frame(first + i);
      assert.equal(sheet, name);
      assert.equal(row * cols + col, i);
    }
  }
  for (let id = 72; id < 128; id++) {
    const { sheet, col, row, rows } = frame(id);
    assert.equal(sheet, id < 100 ? 'ruins' : 'magic');
    assert.equal(rows, 7);
    assert.equal(row * 4 + col, (id - 72) % 28);
  }
});

test('all returning bosses render their own portrait at finite positions', () => {
  const drawn = [];
  const brush = new Proxy(
    { sprite: (id, x, y, w) => drawn.push({ id, x, y, w }) },
    { get: (obj, prop) => obj[prop] || (() => {}) }
  );
  const forest = createForest(brush, brush, brush);
  const run = new Thornkeep.Run(0);
  run.start();
  for (const { boss } of Thornkeep.maps.slice(10)) {
    const e = run.spawn({ ...boss, door: 0, index: 0, resist: {} });
    run.move(e, Thornkeep.step);
    drawn.length = 0;
    forest.frame(run, 0, 0);
    assert.ok(drawn.some((s) => s.id === boss.sprite && Number.isFinite(s.x + s.y + s.w)), boss.name);
    run.enemies.length = 0;
  }
});
