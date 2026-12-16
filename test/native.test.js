const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// Drive the exact UI scripts embedded by Qt. Record paint commands so clicks
// use the positions of the visible labels, including on the taller 3:2 display.
function game(height = 1115, prefs = new Map()) {
  const commands = [];
  const rings = [];
  const art = [];
  const draw = new Proxy(
    {
      trim: (name, x, y, w, h) => art.push({ name, x, y, w, h }),
      vista: (name, x, y, w, h) => art.push({ name, x, y, w, h }),
      text: (x, y, label) => commands.push({ x, y, label }),
      ring(x, y, rx, ry, color, weight, dashed) {
        if (dashed) rings.push([rx, ry]);
      },
    },
    {
      get: (obj, prop) => obj[prop] || (() => {}),
    }
  );
  const updates = [],
    restarts = [];
  const desktop = {
    setting: (k, fallback) => prefs.get(k) || fallback,
    store: (k, v) => prefs.set(k, v),
    chime() {},
    fullscreen() {},
    version: () => 'test',
    ready: () => false,
    updating: () => false,
    status: () => '',
    download: (channel) => updates.push(channel),
    restart: (id, difficulty, custom, modeId) => {
      restarts.push([id, difficulty, modeId]);
      return true;
    },
  };
  const code = [
    'src/enemies.js',
    'src/clearings.js',
    'src/campaign.js',
    'src/effects.js',
    'src/spirits.js',
    'src/garden.js',
    'src/campaign-modes.js',
    'src/planning.js',
    'src/statistics.js',
    'src/game.js',
    'src/custom.js',
    'src/controls.js',
    'src/apparitions.js',
    'src/forest.js',
    'native/desktop.js',
  ]
    .map((name) => fs.readFileSync(path.resolve(__dirname, '..', name), 'utf8'))
    .join('\n');
  // Keep the random nest reproducible for recorded custom-game placements.
  const app = vm.runInNewContext('Math.random = () => 0;\n' + code, {
    desktop,
    screen: draw,
    trail: draw,
    board: draw,
  });
  function paint(dt = 0, focused = true) {
    commands.length = 0;
    rings.length = 0;
    art.length = 0;
    return app.frame(dt, height, focused);
  }
  function label(name) {
    const c = commands.findLast((c) => c.label === name) || commands.findLast((c) => c.label.includes(name));
    assert.ok(c, 'Expected label ' + name + ' among ' + commands.map((c) => c.label).join(', '));
    return c;
  }
  function click(x, y) {
    app.pointer(x, y, true);
    paint();
  }
  function press(name) {
    const { x, y } = label(name);
    click(x, y);
  }
  function hover(name) {
    const { x, y } = label(name);
    app.pointer(x, y, false);
    paint();
  }
  function tile(col, row, click = true) {
    app.pointer(241 + 70 * col, 185 + 57 * row + (height - 941) / 2, click);
    paint();
  }
  function key(value) {
    app.key(value);
    paint();
  }
  paint();
  const visible = (name) => commands.some((c) => c.label.includes(name));
  return { app, paint, press, hover, tile, key, label, visible, rings, art, desktop, updates, restarts };
}

test('menu highlights follow focus and the route preview uses the selected garden', () => {
  for (const height of [941, 1115]) {
    const { art, press, key, label } = game(height);
    const selected = (text) => {
      const { x, y, w, h } = art.find((a) => a.name === 'jade');
      assert.equal(x + w / 2, label(text).x);
      assert.equal(y + h / 2, label(text).y);
      for (const a of art) assert.ok(a.y >= 0 && a.y + a.h <= height, a.name);
    };
    selected('Campaign');
    key('down');
    selected('Custom Game');
    key('l');
    press('Campaign');
    assert.ok(art.some((a) => a.name === 'eclipse' && a.w === 500 && a.h === 260));
    press('Start map');
    assert.ok(art.some((a) => a.name === 'treasury'));
    press('Menu');
    selected('Back to game');
  }
});

test('the dock keeps wave controls in place and only offers Undo for planning changes', () => {
  for (const height of [941, 1115]) {
    const { press, label, visible, key, tile } = game(height);
    press('Campaign');
    press('Start map');
    const { x, y } = label('Start wave');
    assert.ok(y > height - 90);
    assert.equal(visible('Undo'), false);
    tile(10, 4);
    press('Undo');
    label('50');
    assert.equal(visible('Undo'), false);
    tile(10, 4);
    press('1×');
    press('2×');
    press('4×');
    label('1×');
    key('2');
    press('Start wave');
    assert.ok(label('Bud').y < 80);
    for (const name of ['Undo', 'Restart', 'Sound', 'Fullscreen', 'Settings', '1×', '4×'])
      assert.equal(visible(name), false, name);
    for (const name of ['Menu', 'Wave 01 / 20', '100', '40', '2×', 'Pause'])
      assert.ok(label(name).y > height - 90, name);
    assert.deepEqual(label('Pause'), { x, y, label: 'Pause' });
    press('Wave 01');
    label('Wave forecast');
    key('escape');
    assert.deepEqual(label('Resume'), { x, y, label: 'Resume' });
    press('Resume');
    press('Menu');
    press('Restart');
    press('Keep playing');
    label('Resume');
    label('40');
  }
});

test('speed shortcuts step between 1× and 4× only on the board', () => {
  const { press, key, label } = game();
  key('faster');
  press('Campaign');
  press('Start map');
  label('1×');
  key('faster');
  label('2×');
  key('.');
  label('2×');
  key(',');
  label('2×');
  key('?');
  label('Shift+,');
  label('Shift+.');
  key('faster');
  key('escape');
  label('2×');
  key(' ');
  key('faster');
  label('4×');
  key('faster');
  label('4×');
  key('slower');
  label('2×');
  key(' ');
  key('slower');
  label('1×');
  key('slower');
  label('1×');
  label('Resume');
});

test('the dock keeps the chosen speed and a manual change ends the approach', () => {
  const { press, key, label, paint, visible } = game();
  press('Campaign');
  press('Start map');
  press('Start wave');
  paint(1);
  label('Approach 4×');
  label('1×');
  key('2');
  paint(0.1);
  assert.equal(visible('Approach'), false);
  label('2×');
});

test('auto-start leaves five real seconds to plan and waits for the board to be active', () => {
  const { press, key, tile, label, paint } = game();
  press('Campaign');
  press('Start map');
  press('Auto off');
  key('4');
  paint(10);
  press('Start wave');
  tile(10, 4);
  label('40');
  press('Pause');
  tile(6, 9);
  label('30');
  paint(10);
  press('Resume');
  paint(15);
  label('Start in 5s');
  tile(6, 9);
  press('Sell');
  press('Undo');
  paint(2);
  label('Start in 3s');
  press('Menu');
  paint(10);
  press('Back to game');
  key('w');
  paint(10);
  key('escape');
  paint(10, false);
  label('Start in 3s');
  press('Auto on');
  paint(10);
  label('Start wave');
  press('Auto off');
  paint(4.9);
  label('Start in 1s');
  paint(0.1);
  label('Pause');
  label('Wave 02');
  paint(15);
  press('Start in 5s');
  label('Pause');
  label('Wave 03');
});

test('launch waits for a map and difficulty, with settings and help available before play', () => {
  const { press, key, label, tile, paint } = game();
  key('escape');
  key(' ');
  tile(10, 4);
  press('Settings');
  press('Sound on');
  label('Sound off');
  key('escape');
  press('Help');
  label('Protect the base');
  press('×');
  press('Campaign');
  label('Last Light');
  label('Locked');
  for (const mode of ['Easy', 'Normal', 'Hard', 'Expert']) press(mode);
  label('140% enemy health');
  press('Start map');
  label('50');
  press('Start wave');
  press('Menu');
  label('Expert');
  paint(60);
  press('Campaign');
  press('Easy');
  press('Start map');
  press('Keep playing');
  label('PAUSED');
  key('w');
  label('EXPERT');
  label('31 health');
});

test('Quit game works by mouse at launch and by keyboard after returning to the menu', () => {
  const { desktop, press, key } = game(941);
  let quits = 0;
  desktop.quit = () => quits++;
  press('Quit game');
  assert.equal(quits, 1);
  press('Campaign');
  press('Start map');
  press('Menu');
  key('up');
  key('enter');
  assert.equal(quits, 2);
});

test('native controls keep placement aligned, pause on blur and upgrade during combat', () => {
  for (const height of [941, 1115]) {
    const { app, tile, press, key, label, paint } = game(height);
    press('Campaign');
    press('Start map');
    tile(10, 4);
    tile(10, 4);
    press('Choose type');
    press('Guard');
    key('escape');
    key('z');
    key('z');
    label('50');
    tile(10, 4);
    tile(10, 4);
    press('Choose type');
    press('Guard');
    press('Start wave');
    app.blur();
    paint();
    label('PAUSED');
    press('Upgrade');
    press('Volley');
    label('LEVEL 2');
    label('LEVEL 3 · ABILITY UPGRADE');
    press('Details');
    label('Up to 2 extra shots');
    key('escape');
    key('4');
    key(' ');
    paint(6);
    label('Wave 02');
    label('100');
    label('26');
    tile(10, 4);
    press('+50 gold');
    label('76');
    key('w');
    press('20');
    label('6 × Ember chain');
    press('09');
    label('Mortar −45%');
  }
});

test('a pinned tower takes precedence over hover and U never picks a form', () => {
  for (const height of [941, 1115]) {
    const { app, tile, press, key, label, visible, paint } = game(height);
    press('Custom Game');
    press('Maze Builder');
    press('Start game');
    for (const col of [8, 10]) {
      tile(col, 4);
      tile(col, 4);
      press('Choose type');
      press('Guard');
      key('escape');
    }
    tile(8, 4);
    const upgrade = label('Upgrade');
    assert.ok(upgrade.y < 80);
    label('23 → 38 damage');
    assert.equal(visible('CURRENT'), false);
    press('Details');
    assert.ok(label('CURRENT').y < 156);
    label('Up to 1 extra shot');
    press('Details');
    app.pointer(941, 413 + (height - 941) / 2, false);
    paint();
    key(' ');
    key('u');
    key('a');
    label('LEVEL 2 / 5');
    label('120');
    tile(10, 4);
    label('LEVEL 1 / 5');
    key(' ');
    key('u');
    key('a');
    label('LEVEL 2 / 5');
    label('100');
    key('escape');
    tile(11, 4);
    key('u');
    assert.ok(label('Guard').y < 80);
    label('90');
    press('Back');
    label('BASIC TOWER');
    key('escape');
    key('u');
    assert.equal(visible('Upgrade '), false);
  }
});

test('a tower stays ready to upgrade across combat, planning and automatic wave starts', () => {
  const { tile, press, key, label, visible, paint } = game();
  press('Campaign');
  press('Start map');
  press('Auto off');
  tile(10, 4);
  tile(10, 4);
  press('Choose type');
  press('Guard');
  const upgrade = label('Upgrade');
  press('Start wave');
  assert.deepEqual(label('Upgrade'), upgrade);
  assert.equal(visible('Sell'), false);
  paint(60);
  label('Wave 02');
  assert.deepEqual(label('Upgrade'), upgrade);
  label('Sell');
  press('Upgrade');
  press('Volley');
  label('LEVEL 2 / 5');
  label('Start in 5s');
  paint(5);
  label('LEVEL 2 / 5');
  assert.equal(visible('Sell'), false);
  key('escape');
  assert.equal(visible('Upgrade '), false);
  assert.equal(paint(), true);
  key('escape');
  label('Back to game');
});

test('one board click dismisses details without previewing or buying a bud', () => {
  const { app, tile, press, label, visible, paint, rings } = game(941);
  press('Campaign');
  press('Start map');
  tile(10, 4);
  tile(10, 4);
  press('Choose type');
  press('Guard');
  app.pointer(241 + 70 * 11, 185 + 57 * 4, false);
  paint();
  assert.deepEqual(rings, [[2.7 * 70, 2.7 * 57]]);
  tile(11, 4);
  assert.equal(visible('Upgrade '), false);
  assert.equal(label('20').label, '20');
  tile(11, 4);
  assert.equal(label('10').label, '10');
  tile(11, 4);
  label('BASIC TOWER');
  tile(10, 4);
  label('LEVEL 1 / 5');
  tile(10, 4);
  assert.equal(visible('Upgrade '), false);
  assert.equal(label('10').label, '10');
  for (const action of ['Start wave', 'Pause']) {
    press(action);
    tile(10, 4);
    tile(12, 4);
    assert.equal(visible('Upgrade '), false);
    assert.equal(label('10').label, '10');
  }
});

test('right-click can dismiss details repeatedly without opening the menu', () => {
  const { app, tile, press, visible, paint } = game();
  press('Campaign');
  press('Start map');
  tile(10, 4);
  tile(10, 4);
  press('Start wave');
  app.back();
  assert.equal(paint(), true);
  assert.equal(visible('BASIC TOWER'), false);
  app.back();
  assert.equal(paint(), true);
});

test('updating from Menu keeps the selected clearing before the first placement', () => {
  const { press, desktop, paint, restarts } = game();
  press('Campaign');
  press('Hard');
  press('Start map');
  press('Menu');
  press('Settings');
  press('Update now');
  desktop.ready = () => true;
  paint();
  assert.deepEqual(restarts, [[0, 'Hard', 'basic']]);
});

test('landscapes persist and can change mid-wave without restarting the run', () => {
  const prefs = new Map();
  const g = game(941, prefs);
  g.key('l');
  assert.equal(prefs.get('landscape'), 'eclipse');
  g.press('Settings');
  g.press('Terrace');
  assert.equal(prefs.get('landscape'), 'terrace');
  const next = game(1115, prefs);
  next.press('Campaign');
  next.press('Start map');
  next.tile(10, 4);
  next.press('Start wave');
  next.key('l');
  assert.equal(prefs.get('landscape'), 'moonveil');
  next.key('l');
  assert.equal(prefs.get('landscape'), 'eclipse');
  next.label('Pause');
  next.label('40');
  next.key('l');
  assert.equal(prefs.get('landscape'), 'terrace');
  next.label('Pause');
  next.press('Menu');
  next.press('Settings');
  next.press('Eclipse');
  next.press('Terrace');
  assert.equal(prefs.get('landscape'), 'terrace');
});

test('native preferences survive a relaunch and pending updates wait for a new run', () => {
  const prefs = new Map();
  const g = game(1115, prefs);
  g.press('Campaign');
  g.press('Hard');
  g.press('Start map');
  g.tile(10, 4);
  g.press('Menu');
  g.press('Settings');
  g.press('Experimental');
  g.press('Update now');
  assert.deepEqual(g.updates, ['experimental']);
  g.desktop.ready = () => true;
  g.key('escape');
  g.press('Back to game');
  g.key(' ');
  assert.deepEqual(g.restarts, []);
  g.press('Menu');
  g.press('Restart');
  g.press('Restart');
  assert.deepEqual(g.restarts, [[0, 'Hard', 'basic']]);
  const next = game(941, prefs);
  next.press('Settings');
  next.press('Update now');
  next.press('Stable');
  next.press('Update now');
  assert.deepEqual(next.updates, ['experimental', 'stable']);
  next.desktop.ready = () => true;
  next.paint();
  assert.deepEqual(next.restarts, [[-1, '', '']]);
});

test('a campaign win offers the next map on the same difficulty', () => {
  const { press, key, tile, paint, label, visible } = game();
  press('Campaign');
  press('Easy');
  press('Start map');
  for (const [col, form, waves] of [
    [10, 'Guard', 6],
    [12, 'Focus', 5],
    [14, 'Mortar', 4],
    [16, 'Guard', 5],
  ]) {
    tile(col, 4);
    key('u');
    press(form);
    for (let i = 0; i < waves; i++) {
      key('u');
      if (visible('Permanent')) key('a');
      key('u');
      if (visible('Permanent')) key('a');
      key(' ');
      paint(60);
    }
    key('escape');
  }
  press('Results');
  label('A perfect defense');
  label('Back home');
  label('Quit game');
  assert.equal(visible('New map'), false);
  press('Next map');
  label('Wave 01');
  press('Menu');
  label('Glasswater   ·   Easy');
});

test('scores are separate but unlocks are shared, including keyboard navigation and retries', () => {
  const prefs = new Map([
    ['score/Easy/0', '98'],
    ['score/1', '52'],
  ]);
  const { key, press, label, paint, visible } = game(941, prefs);
  key('enter');
  label('Best 52 lives');
  key('left');
  label('Best 98 lives');
  key('up');
  key('up');
  key('down');
  key('down');
  key('down');
  label('Clear Split Root to unlock');
  key('enter');
  label('Clear Split Root to unlock');
  key('up');
  label('Old Hart   ·   Level 1');
  key('enter');
  press('Menu');
  label('Split Root   ·   Easy');
  press('Back to game');
  for (let i = 0; i < 3; i++) {
    key(' ');
    paint(60);
  }
  label('Back home');
  label('Quit game');
  assert.equal(visible('Next map'), false);
  assert.equal(visible('New map'), false);
  press('Play again');
  press('Menu');
  label('Easy');
  press('Back to game');
  label('Wave 01');
});

test('entrances and the base show hints without spending gold', () => {
  const { app, paint, press, label, tile } = game(941, new Map([['score/3', '100']]));
  press('Campaign');
  press('Hush Lake');
  press('Start map');
  for (const [px, py, hint] of [
    [1571, 299, 'Entrance A'],
    [1081, 812, 'Entrance B'],
    [101, 299, 'Entrance C'],
    [101, 641, 'Base   ·   100 lives left'],
  ]) {
    app.pointer(px, py, false);
    paint();
    label(hint);
    app.pointer(px, py, true);
  }
  tile(0, 8);
  label('50');
  tile(0, 10);
  label('40');
});

test('the forecast shows enemy health and how many lives each enemy costs at the base', () => {
  const { press, key, label } = game();
  press('Campaign');
  press('Start map');
  label('LIVES');
  assert.equal(label('100').label, '100');
  key('w');
  label('health   ·   1.32 tiles/s   ·   costs 5 lives at the base');
  press('11');
  label('costs 1 life at the base');
});

test('later maps preview tower range before purchase and show the next upgrade', () => {
  const { press, hover, tile, label, rings } = game(1115, new Map([['score/4', '100']]));
  press('Campaign');
  press('Last Light');
  press('Start map');
  tile(15, 3);
  tile(15, 3);
  press('Choose type');
  hover('Moonflower');
  label('+20% ally damage');
  assert.deepEqual(rings, [[3.25 * 70, 3.25 * 57]]);
  hover('Frost');
  label('2.5 seconds');
  label('45% slower');
  assert.deepEqual(rings, [[2.75 * 70, 2.75 * 57]]);
  hover('Bramble');
  label('8 adjacent tiles');
  assert.deepEqual(rings, []);
  hover('Focus');
  assert.deepEqual(rings, [[4.5 * 70, 4.5 * 57]]);
  press('Focus');
  press('Details');
  label('range 4.5');
  label('· range 5');
});

test('all four new forms can be toggled, previewed, planted and upgraded in Custom Game', () => {
  const { press, hover, tile, label, key } = game(941);
  press('Custom Game');
  press('Maze Builder');
  press('Advanced');
  press('500');
  for (const name of ['Reaper', 'Thunder', 'Flytrap', 'Hawkeye']) {
    press(name);
    label('11 tower types');
    press(name);
    label('12 tower types');
  }
  press('Start game');
  for (const [col, name, skill] of [
    [1, 'Reaper', '+50% damage'],
    [2, 'Thunder', '2 jumps'],
    [3, 'Flytrap', '5 seconds'],
    [4, 'Hawkeye', '+10% damage per tile'],
  ]) {
    tile(col, 4);
    tile(col, 4);
    press('Choose type');
    hover(name);
    label(skill);
    press(name);
    press('Upgrade');
    key('a');
    label('LEVEL 3 · ABILITY UPGRADE');
    key('escape');
  }
});

test('Custom Game offers a 200-wave Marathon with a paged forecast and a separate restart', () => {
  const { press, key, label } = game(941);
  press('Custom Game');
  press('Marathon');
  press('Start game');
  label('Wave 01 / 200');
  key('w');
  for (let i = 0; i < 9; i++) press('Next');
  press('200');
  label('Crown breaker');
  label('Level 2');
  label('6 mites');
  key('escape');
  press('Menu');
  press('Restart');
  label('Wave 01 / 200');
  press('Menu');
  press('Campaign');
  press('Start map');
  label('Wave 01 / 20');
});

test('a custom win offers a new map with the same rules and never writes a campaign score', () => {
  const prefs = new Map();
  const { press, key, label, tile, paint, visible } = game(1115, prefs);
  press('Custom Game');
  press('Maze Builder');
  press('5');
  press('Advanced');
  press('500');
  press('200');
  press('Start game');
  label('200/200');
  for (const [col, form] of [
    [15, 'Guard'],
    [16, 'Focus'],
  ]) {
    tile(col, 2);
    tile(col, 2);
    press('Choose type');
    press(form);
    for (let i = 0; i < 4; i++) {
      press('Upgrade');
      if (!i) key('a');
    }
    key('escape');
  }
  for (let i = 0; i < 4; i++) {
    key(' ');
    paint(60);
  }
  key('4');
  key(' ');
  for (let i = 0; i < 300 && !visible('Results'); i++) paint(0.05);
  label('Results');
  assert.equal(visible('A perfect defense'), false);
  key('t');
  paint(2);
  label('Tower statistics');
  key('escape');
  label('A perfect defense');
  label('200 lives left');
  assert.equal(prefs.size, 0);
  assert.equal(visible('Next map'), false);
  press('New map');
  label('Randomize map');
  press('Start game');
  label('Wave 01 / 5');
  label('500');
  label('200/200');
  press('Menu');
  press('Campaign');
  label('Locked');
});

test('a finished game can quit or return to the start screen without a resumable run', () => {
  const { press, paint, label, visible, desktop, key, app } = game(941);
  let quits = 0;
  desktop.quit = () => quits++;
  press('Custom Game');
  press('Last Stand');
  label('1 life');
  press('Start game');
  press('Start wave');
  paint(60);
  label('You ran out of lives');
  label('New map');
  press('Quit game');
  assert.equal(quits, 1);
  press('Back home');
  key('escape');
  assert.ok(app.atMenu());
  assert.equal(visible('Back to game'), false);
  assert.equal(visible('Restart'), false);
  press('Campaign');
  label('Start map');
});

test('a custom run survives a declined replacement and carries its settings across an update', () => {
  const { press, label, key, desktop, tile } = game();
  key('down');
  key('enter');
  press('Maze Builder');
  press('Advanced');
  press('70%');
  press('Guard');
  press('Start game');
  tile(10, 4);
  tile(10, 4);
  press('Choose type');
  assert.throws(() => label('Guard'), /Expected label/);
  press('Focus');
  label('+28 gold');
  press('Menu');
  press('Custom Game');
  press('Last Stand');
  press('Start game');
  press('Keep playing');
  press('Menu');
  label('Normal');
  press('Back to game');
  label('160');
  let saved;
  desktop.ready = () => true;
  desktop.restart = (id, name, raw) => {
    saved = raw;
    return true;
  };
  press('Menu');
  press('Restart');
  press('Restart');
  assert.equal(JSON.parse(saved).selling, 70);
  const next = game();
  next.app.loadCustom(saved);
  next.paint();
  next.label('200');
  next.tile(10, 4);
  next.tile(10, 4);
  next.label('+7 gold');
});

test('every mutation choice shows its best use, effect and tip together before picking', () => {
  const { Setup } = require('../src/custom.js');
  const { Garden } = require('../src/game.js');
  const { app, paint, label, visible } = game(941);
  const setup = new Setup();
  setup.mode('Mutations');
  setup.set('resistances', 'Off');
  setup.set('towers', [1]);
  const seen = new Set();
  for (let seed = 0; seed < 30 && seen.size < Garden.cards.length; seed++) {
    setup.set('seed', seed);
    app.loadCustom(JSON.stringify(setup.settings));
    paint();
    label('Choose a mutation');
    const offers = Garden.cards.filter((card) => visible(card.title));
    assert.equal(offers.length, 3);
    for (const card of offers) {
      const title = label(card.title);
      assert.match(card.best, /^Best /);
      assert.equal(label(card.best).y, title.y);
      assert.ok(label(card.info).y > title.y);
      assert.ok(label(card.tip).y > label(card.info).y);
      seen.add(card.id);
    }
  }
  assert.equal(seen.size, Garden.cards.length);
});

test('Wild Garden starts with cards, preserves planning controls and reports the last wave', () => {
  const { press, key, label, tile, paint, visible } = game(941);
  press('Custom Game');
  press('Garden');
  press('Wild Garden');
  label('Dream Bat');
  press('Maze Builder');
  press('Start game');
  label('Choose a mutation');
  key('escape');
  key(' ');
  label('Choose a mutation');
  key('3');
  tile(2, 6);
  tile(15, 2);
  tile(15, 2);
  press('Choose type');
  press('Focus');
  press('Upgrade');
  press('Surge');
  press('Upgrade');
  press('Auto off');
  key(' ');
  paint(2.5);
  assert.equal(visible('Grave Robber'), false);
  key('v');
  label('Your garden');
  label('Briar Teeth');
  label('Grave Robber ·');
  key('escape');
  label('Resume');
  key(' ');
  paint(60);
  label('Wave 02');
  label('Briar Teeth');
  label('Start in 5s');
  key('v');
  label('Your garden');
  key('escape');
  paint(5);
  label('Pause');
  paint(60);
  paint(5);
  paint(60);
  label('Choose a mutation');
  key('escape');
  paint(10);
  assert.equal(visible('Start in'), false);
  key(' ');
  key('1');
  label('Start in 5s');
});

const firstHollow = [
  [10, 4, '1', 6],
  [12, 4, '2', 5],
  [14, 4, '3', 4],
  [16, 4, '1', 5],
];

function defend({ tile, key, paint, visible }, plan) {
  for (const [i, [col, row, form, waves]] of plan.entries()) {
    if (i) key('escape');
    tile(col, row, false);
    key('e');
    key('r');
    key(form);
    key(form);
    for (let wave = 0; wave < waves; wave++) {
      key('r');
      if (visible('Permanent')) key('a');
      key('u');
      if (visible('Permanent')) key('a');
      key(' ');
      paint(60);
      if (visible('Choose a mutation')) key('1');
    }
  }
}

test('keyboard and pointer movement alone can win a campaign map and continue to the next', () => {
  const ui = game(941);
  const { key, label } = ui;
  key('enter');
  key('tab');
  key('left');
  key('enter');
  defend(ui, firstHollow);
  label('A perfect defense');
  key('enter');
  key('escape');
  label('Glasswater   ·   Easy');
});

test('form keys preview without spending, ignore unavailable slots and override board shortcuts', () => {
  const { tile, key, label, press, visible, rings, desktop } = game(941);
  let fullscreen = 0;
  desktop.fullscreen = () => fullscreen++;
  press('Custom Game');
  press('Maze Builder');
  press('Advanced');
  press('Guard');
  press('Start game');
  tile(8, 4, false);
  key('e');
  label('190');
  const undo = label('Undo');
  key('r');
  for (const k of ['1', '1', 'enter', '2', '4', 'w', 'a', 'f']) key(k);
  label('190');
  label('1×');
  label('Auto off');
  assert.equal(fullscreen, 0);
  assert.equal(visible('Wave forecast'), false);
  assert.deepEqual(label('Undo'), undo);
  assert.ok(undo.y > 850);
  label('HAWKEYE');
  key('w');
  assert.deepEqual(rings, [[2.75 * 70, 2.75 * 57]]);
  key('enter');
  label('Frost');
  label('170');
  key('a');
  label('Auto on');
  key('4');
  label('4×');
  key('x');
  label('200');
  key('z');
  label('170');
});

test('E pins and switches, Esc releases and the range follows the upgrade target', () => {
  const { tile, key, press, label, rings } = game(941);
  press('Custom Game');
  press('Maze Builder');
  press('Start game');
  for (const [col, form] of [
    [7, '1'],
    [9, '2'],
  ]) {
    tile(col, 4, false);
    key('e');
    key('r');
    key(form);
    key('enter');
  }
  tile(7, 4, false);
  key('e');
  tile(9, 4, false);
  assert.deepEqual(rings, [[2.7 * 70, 2.7 * 57]]);
  key('r');
  key('a');
  label('Guard');
  label('LEVEL 2 / 5');
  key('e');
  label('Focus');
  label('LEVEL 1 / 5');
  tile(7, 4, false);
  key('escape');
  key('u');
  label('Guard');
  label('LEVEL 3 / 5');
  tile(9, 4, false);
  key('r');
  key('a');
  label('Focus');
  label('LEVEL 2 / 5');
});

test('Tab navigates setup sections and shortcuts reach mutations, the Garden and restart confirmation', () => {
  const { key, tile, label, visible } = game();
  const keys = (...list) => list.forEach(key);
  keys('down', 'enter', 'right', 'enter', 'tab', 'left', 'enter', 'tab', 'left', 'enter', ' ');
  label('Choose a mutation');
  key('1');
  label('200');
  tile(15, 2, false);
  keys('e', 'r', '2', '2', 'r', 'a', 'r', 'd');
  label('SURGE');
  keys('v');
  label('Your garden');
  keys('escape', 'escape', 'escape', 'down', 'enter');
  label('Keep playing');
  key('enter');
  assert.equal(visible('Keep playing'), false);
  label('110');
  keys('escape', 'down', 'enter', 'right', 'enter');
  label('200');
});

test('keyboard focus reaches settings and the losing screen without clicking', () => {
  const { key, paint, label, app, updates } = game();
  const keys = (...list) => list.forEach(key);
  keys('down', 'down', 'enter', 'right', 'enter', 'tab', 'enter');
  label('Sound off');
  keys('backtab', 'right', 'enter', 'tab', 'left', 'enter');
  assert.deepEqual(updates, ['experimental']);
  keys('escape', 'up', 'enter', 'right', 'right', 'right', 'enter', ' ', ' ');
  paint(60);
  label('You ran out of lives');
  keys('right', 'enter');
  assert.ok(app.atMenu());
});

test('blueprint gestures, heatmap keys and the level 2 picker respect planning and gold', () => {
  const { app, tile, key, label, press, paint, visible } = game(941);
  press('Campaign');
  press('Start map');
  press('Blueprint');
  tile(10, 4);
  app.pointer(1431, 413, false, true);
  paint();
  label('8 planned  ·  80 gold');
  label('50');
  press('Heatmap');
  key('right');
  tile(12, 4, false);
  label('longest lock');
  key('p');
  key('b');
  label('3 planned');
  label('0');
  press('Undo');
  label('8 planned');
  key('escape');
  tile(10, 4);
  key('r');
  press('Guard');
  key('r');
  label('Heavy');
  label('20');
  key('escape');
  label('LEVEL 1 / 5');
  key('r');
  key('b');
  key('d');
  label('HEAVY');
  label('0');
  key('escape');
  key('z');
  tile(10, 4);
  key('r');
  press('Volley');
  key('d');
  label('VOLLEY');
  key(' ');
  key('p');
  assert.equal(visible('Blueprint'), false);
  paint(60);
  key('p');
  label('7 planned');
  key('w');
  press('03');
  label('Sprints after 4 straight tiles');
});

test('statistics pause combat and countdown, compare Buds on the map and return to results', () => {
  const { press, key, label, tile, paint, visible } = game(941);
  press('Campaign');
  press('Start map');
  press('Stats  T');
  label('Waiting for the first wave');
  key('t');
  tile(10, 4);
  tile(0, 0);
  press('Auto off');
  press('Start wave');
  key('t');
  paint(15);
  label('Waiting for the first wave');
  key('escape');
  press('Resume');
  paint(60);
  key('t');
  paint(10);
  press('+ Bud × 2');
  press('Top left · No targets');
  label('Column 1, row 1');
  label('No enemies to attack');
  press('Locate on map');
  label('WAVE 1 LAYOUT');
  press('All waves');
  press('Damage / gold');
  press('Back to list');
  label('− Bud × 2');
  key('escape');
  label('Start in 5s');
  press('Auto on');
  for (let i = 0; i < 6 && !visible('You ran out of lives'); i++) {
    key(' ');
    paint(60);
  }
  press('Statistics  T');
  label('(lost)');
  key('t');
  label('You ran out of lives');
});

test('campaign pages preview locked bosses, preserve all six old clears and reject unavailable launches', () => {
  const prefs = new Map(Array.from({ length: 6 }, (_, i) => ['score/' + i, '100']));
  const { app, key, press, label, visible, paint } = game(941, prefs);
  app.load(0, 'Normal', 'unknown');
  paint();
  assert.ok(app.atMenu());
  press('Campaign');
  label('6 / 30 cleared');
  label('Marsh king   ·   Level 1');
  press('Mutation');
  label('0 / 30 cleared');
  label('Choose three mutations');
  press('Living Map');
  label('0 / 30 cleared');
  label('Magic spreads from a spirit’s home');
  press('Basic');
  label('6 / 30 cleared');
  press('07');
  key('up');
  label('Moonchaser   ·   Level 1');
  key('down');
  label('Marsh king   ·   Level 1');
  press('13–18');
  label('Amber Queen   ·   Level 2');
  press('25–30');
  press('Thornkeep');
  label('Kingsbane   ·   Level 3');
  label('Clear Hollow Prism to unlock');
  key('enter');
  assert.equal(visible('Start wave'), false);
  press('07–12');
  press('Hard');
  press('Start map');
  press('Menu');
  label('Reed Steps   ·   Hard');
});

test('a Basic victory on the last page finishes the campaign, keeps the score and replays map 30', () => {
  const prefs = new Map(Array.from({ length: 29 }, (_, i) => ['score/' + i, '100']));
  const ui = game(941, prefs);
  const { press, label, visible } = ui;
  press('Campaign');
  label('29 / 30 cleared');
  label('Kingsbane   ·   Level 3');
  press('Start map');
  defend(ui, [
    [8, 0, '1', 6],
    [10, 0, 'w', 5],
    [10, 1, '3', 4],
    [3, 1, '2', 3],
    [6, 3, '2', 2],
  ]);
  label('Campaign complete');
  assert.equal(visible('Next map'), false);
  assert.equal(prefs.get('score/29'), '100');
  press('Play again');
  press('Menu');
  label('Thornkeep   ·   Normal');
});

test('Mutation keeps its rules and save slot through Next map, Restart and updates', () => {
  const prefs = new Map([['score/0', '90']]);
  const ui = game(941, prefs);
  const { press, key, paint, label, desktop, restarts } = ui;
  press('Campaign');
  label('1 / 30 cleared');
  press('Mutation');
  label('0 / 30 cleared');
  press('Easy');
  press('Start map');
  label('Choose a mutation');
  label('The Moon Blinks');
  label('each enemy walks back up to 4 tiles');
  label('Build near the moon');
  label('damage per hit this wave');
  key('1');
  defend(ui, firstHollow);
  press('Next map');
  assert.equal(prefs.get('score/mutation/Easy/0'), '100');
  assert.equal(prefs.get('score/0'), '90');
  assert.equal(prefs.has('score/Easy/0'), false);
  label('Choose a mutation');
  key('1');
  press('Menu');
  label('Glasswater   ·   Easy');
  press('Campaign');
  press('Basic');
  press('Start map');
  label('Change map');
  press('Keep playing');
  press('Menu');
  press('Restart');
  press('Restart');
  label('Choose a mutation');
  desktop.ready = () => true;
  paint();
  assert.deepEqual(restarts, [[1, 'Easy', 'mutation']]);
});

test('Living Map shows spirits, recaps and separate scores without mutation prompts', () => {
  const prefs = new Map();
  const ui = game(941, prefs);
  const { press, key, paint, label, visible } = ui;
  press('Campaign');
  press('Living Map');
  press('Start map');
  label('Garden  V');
  key('v');
  label('Hungry Mushroom');
  label('Moon Weaver');
  key('escape');
  defend(ui, firstHollow);
  label('Next map');
  assert.equal(prefs.get('score/living-map/0'), '100');
  assert.equal(prefs.has('score/0'), false);
  press('Next map');
  label('Garden  V');
  press('Menu');
  label('Glasswater   ·   Normal');
  press('Campaign');
  label('1 / 30 cleared');
  press('Basic');
  label('0 / 30 cleared');
  press('Start map');
  assert.equal(visible('Garden  V'), false);
  key(' ');
  paint(60);
  label('Wave 02');
});

test('the tower list scrolls by wheel and keyboard, and pins the exact placement back on the board', () => {
  const { app, press, key, label, visible, tile, paint } = game(941);
  press('Custom Game');
  press('Maze Builder');
  press('Advanced');
  press('500');
  press('Start game');
  for (let col = 1; col <= 12; col++) {
    tile(col, 4, false);
    key('e');
    key('r');
    key('1');
    key('enter');
  }
  tile(15, 4);
  key(' ');
  paint(60);
  key('t');
  label('By tower');
  label('Guard · L1');
  assert.equal(visible('Previous'), false);
  assert.equal(visible('+ Bud'), false);
  assert.ok(app.scroll(50));
  paint();
  label('+ Bud × 1');
  press('+ Bud × 1');
  label('Column 16, row 5');
  press('Pin on board');
  label('Choose type');
  key('t');
  label('Column 16, row 5');
  press('By type');
  label('+ Guard × 12');
  press('By tower');
  assert.ok(app.scroll(-100));
  paint();
  press('Damage ↓');
  key('tab');
  for (let i = 0; i < 12; i++) key('down');
  label('+ Bud × 1');
  key('enter');
  label('Column 16, row 5');
  press('Locate on map');
  assert.equal(app.scroll(1), false);
  press('Back to list');
  label('− Bud × 1');
  key('escape');
  assert.equal(app.scroll(1), false);
});
