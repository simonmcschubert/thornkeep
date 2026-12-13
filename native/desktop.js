// The native client is an immediate-mode interface. Drawing a button registers
// its exact hit area for the next pointer event, in artwork coordinates.
(() => {
  'use strict';
  const { Run, maps, towers, x, y, stats, step, gate, cell, difficulties, normal, difficultyNamed } =
    Thornkeep;
  const forest = createForest(board, screen, trail);
  const gold = '#ffdb91',
    cream = '#fff4db',
    pale = '#b7cbc2',
    dim = '#7d9389',
    dark = '#0b1916',
    edge = '#526655',
    moss = '#1a302b',
    red = '#ff9878';
  const pad = (n) => String(n).padStart(2, '0');
  const percent = (n) => Math.round(n * 100) + '%';
  const scoreKey = (i, mode) => 'score/' + (mode === normal ? '' : mode.name + '/') + i;
  const score = (i, mode) => Number(desktop.setting(scoreKey(i, mode), '0'));
  const unlocked = (i) => i === 0 || difficulties.some((mode) => score(i - 1, mode) > 0);
  let run,
    speed = 1,
    elapsed = 0,
    time = 0,
    lastSound = 0;
  let selected = -1,
    hover = -1,
    dirty = true,
    home = true,
    menuIndex = 0,
    panel = '',
    forecast = 0,
    destination = 0,
    difficulty = normal;
  let mouseX = -1,
    mouseY = -1,
    height = 941,
    targets = [],
    notice = '',
    until = 0;
  let sound = desktop.setting('sound', 'on') === 'on',
    channel = desktop.setting('channel', 'stable');
  const text = (x, y, s, size = 20, color = cream, align = 'left', bold = false, width = 0, serif = false) =>
    screen.text(x, y, String(s), size, color, align, bold, width, serif);
  const title = (x, y, s, size = 36) => text(x, y, s, size, cream, 'left', false, 0, true);
  const caption = (x, y, s) => text(x, y, s.toUpperCase(), 15, gold, 'left', true);
  const wrap = (x, y, w, s, size = 19, color = pale) => text(x, y, s, size, color, 'wrap', false, w);
  const box = (x, y, w, h, fill = dark, border = edge, r = 11) => screen.box(x, y, w, h, r, fill, border);
  function inside(x, y, w, h) {
    return mouseX >= x && mouseY >= y && mouseX < x + w && mouseY < y + h;
  }
  function area(x, y, w, h, action) {
    targets.push({ x, y, w, h, action });
    return inside(x, y, w, h);
  }
  function button(x, y, w, h, label, action, style = 'normal', size = 19) {
    const over = area(x, y, w, h, action) && !!action;
    const active = style === 'active',
      primary = style === 'primary' && action;
    box(
      x,
      y,
      w,
      h,
      primary ? (over ? '#fff1c1' : gold) : over ? '#394335' : active ? '#3b3625' : '#132622',
      over || active || primary ? gold : action ? edge : '#334741',
      9
    );
    text(
      x + w / 2,
      y + h / 2,
      label,
      size,
      !action ? dim : primary ? dark : active || over ? gold : cream,
      'center',
      primary || active,
      w - 14
    );
    return over;
  }
  function notify(s) {
    notice = s;
    until = time + 2.6;
  }
  function tone(n) {
    if (sound) desktop.chime(n);
  }
  function event(kind, origin, end, value) {
    forest.effect(kind, origin, end, value);
    if (kind === 'leak') tone(82);
    if (kind === 'kill' && time - lastSound > 0.14) {
      tone([392, 494, 587, 740][run.gold % 4]);
      lastSound = time;
    }
  }
  function select(id) {
    selected = id;
    hover = -1;
    dirty = true;
  }
  function load(id, mode = run?.difficulty || normal) {
    if (!maps[id] || !unlocked(id)) id = 0;
    if (desktop.ready() && desktop.restart(id, mode.name)) return;
    run = new Run(id, event, mode);
    elapsed = 0;
    forest.clear();
    home = false;
    targets = [];
    panel = '';
    notice = '';
    select(-1);
  }
  function fresh() {
    return !run || (run.phase === 'plan' && !run.waveIndex && !run.plants.size && !run.history.length);
  }
  function blur() {
    if (run?.phase === 'fight') {
      run.pause();
      dirty = true;
    }
  }
  function show(name) {
    blur();
    targets = [];
    panel = name;
    select(-1);
    if (name === 'forecast') forecast = run.waveIndex;
    if (name === 'maps') {
      destination = run?.mapId || 0;
      difficulty = run?.difficulty || normal;
    }
  }
  function menu() {
    show('');
    home = true;
    menuIndex = 0;
  }
  function back() {
    if (panel === 'confirm') home = false;
    if (panel) show('');
    else if (home && run) {
      home = false;
      targets = [];
    } else if (!home && selected !== -1) select(-1);
    else if (!home) menu();
  }
  function requestMap(id, mode) {
    if (fresh() || run.phase === 'won' || run.phase === 'lost') load(id, mode);
    else {
      destination = id;
      difficulty = mode;
      show('confirm');
    }
  }
  function advance() {
    if (run.active) run.pause();
    else if (!run.start()) {
      show('results');
      return;
    }
    elapsed = 0;
    dirty = true;
    hover = -1;
    tone(330);
  }
  function changeWave() {
    select(-1);
    forest.clear();
    if (run.phase === 'plan') {
      notify(
        'Wave ' +
          run.waveIndex +
          ' cleared' +
          (run.paidLater ? '   ·   ' + run.paidLater + ' delayed gold' : '')
      );
      tone(659);
    } else {
      if (run.phase === 'won') {
        const best = Math.max(run.hp, score(run.mapId, run.difficulty));
        desktop.store(scoreKey(run.mapId, run.difficulty), String(best));
        tone(784);
      }
      show('results');
    }
  }
  function simulate(dt) {
    if (run.phase !== 'fight') return;
    elapsed += dt;
    while (elapsed >= step && run.phase === 'fight') {
      run.tick();
      elapsed -= step;
    }
    if (run.phase !== 'fight') changeWave();
  }
  function grow(id) {
    forest.effect('grow', { x: x(id), y: y(id) });
    tone(440 + run.plants.get(id).level * 66);
    dirty = true;
  }
  function buy(kind) {
    if (run.upgrade(selected, kind)) grow(selected);
  }
  function undo() {
    if (run.undo()) {
      select(-1);
      forest.clear();
      tone(294);
    }
  }
  function mute() {
    sound = !sound;
    desktop.store('sound', sound ? 'on' : 'off');
    tone(490);
  }
  function key(k) {
    if (k === 'escape') return back();
    if (k === 'f') desktop.fullscreen();
    if (k === 'm') mute();
    if (panel === 'maps') {
      const next = destination + (k === 'down' ? 1 : k === 'up' ? -1 : 0);
      if (maps[next] && unlocked(next)) destination = next;
      const index = difficulties.indexOf(difficulty);
      if (k === 'left' && index > 0) difficulty = difficulties[index - 1];
      if (k === 'right' && index + 1 < difficulties.length) difficulty = difficulties[index + 1];
      if (k === 'enter') requestMap(destination, difficulty);
      return;
    }
    if (panel) return;
    if (k === '?') show('help');
    if (home) {
      const items = menuItems();
      if (k === 'down') menuIndex = (menuIndex + 1) % items.length;
      if (k === 'up') menuIndex = (menuIndex + items.length - 1) % items.length;
      if (k === 'enter') items[menuIndex][1]();
      return;
    }
    if (k === ' ') advance();
    if (['1', '2', '4'].includes(k)) speed = Number(k);
    if (k === 'z') undo();
    if (k === 'w') show('forecast');
  }
  function pointer(px, py, click) {
    mouseX = px;
    mouseY = py;
    const hit = targets
      .slice()
      .reverse()
      .find((a) => inside(a.x, a.y, a.w, a.h));
    const at = hit || panel || home ? -1 : forest.pick(px, py - (height - 941) / 2);
    if (at !== hover) {
      hover = at;
      dirty = true;
    }
    if (hit) {
      if (home && !panel) menuIndex = targets.indexOf(hit);
      if (click && hit.action) hit.action();
      return !!hit.action;
    }
    if (panel || home) return false;
    const tower = run.plants.has(at);
    const plan = run.phase === 'plan' && run.previews.has(at);
    if (click) {
      if (tower) select(selected === at ? -1 : at);
      else {
        select(-1);
        if (plan) {
          if (!run.previews.get(at)) notify('Blocked  ·  All entrances need a path');
          else if (run.plant(at)) grow(at);
          else notify('A bud costs 10 gold');
        }
      }
    }
    return tower || plan;
  }
  function describe(t) {
    if (t.haste) return '+' + percent(t.haste) + ' fire rate for adjacent towers';
    const bits = [t.damage + ' hit', Number(t.rate.toFixed(2)) + '/s', Number(t.range.toFixed(2)) + ' reach'];
    if (t.slow) bits.push(percent(t.slow) + ' slow');
    if (t.burst) bits.push(t.burst + ' burst');
    if (t.dot) bits.push(t.dot + '/s venom');
    if (t.max) bits.push('up to ' + t.damage * t.max);
    return bits.join('   ·   ');
  }
  function hud() {
    const planning = run.phase === 'plan',
      fighting = run.phase === 'fight',
      active = run.active;
    const bottom = height - 96;
    area(0, 0, 1672, 94, null);
    area(0, bottom, 1672, 96, null);
    screen.rect(0, 0, 1672, 94, '#061512ee');
    screen.rect(0, 93, 1672, 1, '#b495565c');
    screen.rect(0, bottom, 1672, 96, '#061512f5');
    screen.rect(0, bottom, 1672, 1, '#b495565c');
    screen.sprite(0, 48, 45, 73);
    title(91, 34, 'Thornkeep', 34);
    text(93, 68, run.difficulty.name, 18, gold, 'left', true);
    button(
      315,
      20,
      274,
      54,
      pad(run.mapId + 1) + '   ' + run.map.name + '   ▾',
      () => show('maps'),
      'normal',
      21
    );
    caption(634, 32, 'Nest');
    text(634, 62, run.hp + '%', 26, run.hp < 36 ? red : cream, 'left', true);
    caption(757, 32, 'Gold');
    text(757, 62, run.gold, 26, gold, 'left', true);
    button(896, 22, 108, 50, 'Menu', menu);
    button(1014, 22, 121, 50, 'Restart', () => requestMap(run.mapId, run.difficulty));
    button(1145, 22, 116, 50, sound ? 'Sound on' : 'Muted', mute);
    button(1271, 22, 136, 50, 'Fullscreen', () => desktop.fullscreen());
    button(1417, 22, 130, 50, 'Settings', () => show('settings'));
    button(1557, 22, 88, 50, 'Help', () => show('help'));
    const over = area(27, bottom + 13, 530, 70, () => show('forecast'));
    box(27, bottom + 13, 530, 70, over ? moss : '#0b1c18', over ? gold : edge);
    caption(
      47,
      bottom + 32,
      { plan: 'Planning', fight: 'In flight', pause: 'Paused', lost: 'Fallen', won: 'Safe' }[run.phase]
    );
    text(47, bottom + 59, 'Wave ' + pad(run.waveIndex + 1) + ' / 20', 21, cream, 'left', true);
    const spacing = Math.min(82, 336 / run.wave.roster.length);
    run.wave.roster.forEach((unit, i) => {
      screen.sprite(unit.sprite, 221 + spacing * i, bottom + 48, 49);
      text(244 + spacing * i, bottom + 48, unit.size, 19, cream, 'left', true);
    });
    screen.sprite(0, 615, bottom + 45, 61);
    text(
      655,
      bottom + 33,
      planning ? 'Plant a bud    ·    10 gold' : active ? 'Lanes fixed' : 'Run complete',
      21,
      gold,
      'left',
      true
    );
    text(
      655,
      bottom + 62,
      planning && !run.plants.size ? 'Click a square to grow' : 'Click a tower to improve',
      18,
      pale
    );
    button(986, bottom + 20, 111, 56, 'Undo  Z', planning && run.history.length ? undo : null);
    [1, 2, 4].forEach((value, i) =>
      button(
        1123 + 64 * i,
        bottom + 20,
        58,
        56,
        value + '×',
        () => (speed = value),
        value === speed ? 'active' : 'normal',
        21
      )
    );
    button(
      1340,
      bottom + 16,
      305,
      64,
      planning ? 'Start wave' : fighting ? 'Pause' : active ? 'Resume' : 'Results',
      advance,
      'primary',
      25
    );
  }
  function inspector(t) {
    const left = t.x < 9 ? 1110 : 26,
      y = (height - 658) / 2,
      kind = towers[t.type],
      basic = !t.type;
    const w = 536;
    area(left, y, w, 658, null);
    box(left, y, w, 658, '#081813fb', edge, 18);
    const l = left + 22;
    screen.sprite(t.type, l + 34, y + 57, 88);
    caption(l + 86, y + 35, basic ? 'Basic tower' : 'Level ' + (t.level + 1) + ' / 5');
    title(l + 86, y + 72, kind.name, 35);
    button(l + 444, y + 23, 48, 46, '×', () => select(-1), 'normal', 25);
    if (basic) {
      text(l, y + 122, 'Choose one permanent form.', 20, pale);
      let focus = 0;
      for (let i = 1; i <= run.map.forms; i++) {
        const k = towers[i],
          a = l + ((i - 1) % 2) * 252,
          b = y + 150 + Math.floor((i - 1) / 2) * 70;
        const enabled = run.gold >= k.cost;
        const over = area(a, b, 240, 62, enabled ? () => buy(i) : null);
        if (over) focus = i;
        box(a, b, 240, 62, over ? moss : '#10241f', over ? gold : edge);
        screen.sprite(i, a + 32, b + 31, 62);
        text(a + 65, b + 31, k.name, 19, enabled ? cream : dim, 'left', true);
        text(a + 223, b + 31, k.cost, 20, enabled ? gold : dim, 'right', true);
      }
      wrap(l, y + 446, 492, towers[focus].info);
      text(l, y + 548, describe(stats(focus)), 17, gold, 'left', false, 492);
    } else {
      wrap(l, y + 130, 490, kind.info, 21);
      caption(l, y + 254, 'Current');
      text(l, y + 289, describe(t), 18, cream, 'left', true, 492);
      if (run.haste(t) && !t.haste) text(l, y + 326, 'Beacon bonus   +' + percent(run.haste(t)), 19, gold);
      const cost = run.price(t.id, t.type);
      if (isFinite(cost)) {
        caption(l, y + 400, 'Next level');
        text(l, y + 436, describe(stats(t.type, t.level + 1)), 18, cream, 'left', true, 492);
        button(
          l,
          y + 480,
          492,
          64,
          'Upgrade   ·   ' + cost + ' gold',
          cost <= run.gold ? () => buy(t.type) : null,
          'primary',
          22
        );
      } else caption(l, y + 422, 'Fully grown');
    }
    if (run.phase === 'plan')
      button(
        l,
        y + 578,
        492,
        57,
        (t.committed ? 'Sell' : 'Uproot') + '   ·   +' + run.refund(t.id) + ' gold',
        () => {
          run.sell(t.id);
          select(-1);
          tone(247);
        }
      );
  }
  function menuItems() {
    const items = [
      ['Campaign', () => show('maps')],
      ['Settings', () => show('settings')],
      ['Help', () => show('help')],
    ];
    if (run) items.unshift(['Back to game', back]);
    return items;
  }
  function titleScreen() {
    const cx = 836,
      cy = height / 2;
    screen.glow(cx, cy, 720, '#01110ef2');
    screen.glow(cx, cy + 120, 525, '#020f0cd4');
    const crest = cy - 310;
    screen.glow(cx, crest, 120, '#ffb6483a');
    // Mirror the gold veins on the two wings.
    for (const sign of [-1, 1]) {
      const wing = (points) =>
        screen.line(
          points.map(([u, v]) => [cx + sign * u, crest + v]),
          gold,
          2.5
        );
      wing([
        [0, -4],
        [24, -23],
        [51, -29],
        [80, -26],
        [57, -1],
        [27, 8],
        [5, 6],
      ]);
      wing([
        [4, 0],
        [42, -13],
        [80, -26],
      ]);
      wing([
        [33, 7],
        [38, 21],
        [23, 41],
        [22, 24],
        [5, 9],
      ]);
      wing([
        [2, -7],
        [7, -24],
        [18, -36],
      ]);
      screen.oval(cx + sign * 47, crest - 5, 3, 3, gold);
      screen.line(
        [
          [cx + sign * 183, cy - 88],
          [cx + sign * 316, cy - 88],
        ],
        '#ffda8b99',
        1.5
      );
      screen.oval(cx + sign * 183, cy - 88, 3, 3, gold);
    }
    screen.oval(cx, crest + 5, 4, 18, cream);
    text(cx, cy - 190, 'T H O R N K E E P', 112, cream, 'center', false, 0, true);
    text(cx, cy - 88, 'T H E   L A S T   M O T H', 22, gold, 'center', true);
    const items = menuItems();
    const top = cy + (run ? -16 : 12);
    items.forEach(([label, action], i) => {
      const y = top + i * 104;
      area(cx - 226, y, 452, 82, action);
      const focus = i === menuIndex;
      if (focus) screen.glow(cx, y + 41, 280, '#ffbb382e');
      box(cx - 226, y, 452, 82, focus ? gold : '#081c19ed', focus ? cream : '#99845a', 5);
      if (focus) screen.outline(cx - 220, y + 6, 440, 70, '#9d6b31', 1.5);
      text(cx, y + 40, label, 36, focus ? dark : cream, 'center', false, 0, true);
      if (focus) {
        for (const sign of [-1, 1]) {
          const x = cx + sign * 254;
          screen.line(
            [
              [x - 10, y + 41],
              [x, y + 32],
              [x + 10, y + 41],
              [x, y + 50],
              [x - 10, y + 41],
            ],
            gold,
            2
          );
          screen.oval(x, y + 41, 3, 3, gold);
        }
      }
    });
  }
  function campaign(l, y) {
    text(l, y + 137, 'Survive 20 waves on any difficulty to unlock the next clearing.', 21, pale);
    maps.forEach((map, i) => {
      const b = y + 181 + 93 * i,
        allowed = unlocked(i),
        active = i === destination;
      const over = area(l, b, 540, 81, allowed ? () => (destination = i) : null);
      box(l, b, 540, 81, active ? '#3b3625' : over && allowed ? moss : '#10231e', active ? gold : edge);
      text(l + 24, b + 40, pad(i + 1), 22, allowed ? gold : dim);
      text(l + 85, b + 28, map.name, 23, allowed ? cream : pale, 'left', true);
      const count = map.entrances.length;
      text(
        l + 85,
        b + 57,
        count + (count > 1 ? ' entrances' : ' entrance') + '   ·   ' + map.forms + ' forms',
        18,
        pale
      );
      const best = score(i, difficulty);
      text(
        l + 516,
        b + 40,
        !allowed ? 'Locked' : best ? 'Best ' + best + '%' : active ? 'Selected' : 'Open',
        19,
        allowed ? gold : dim,
        'right'
      );
    });
    const right = l + 580;
    previewMap(screen, maps[destination], right, y + 181);
    screen.outline(right, y + 181, 500, 260, edge, 1.5);
    caption(right, y + 487, 'Difficulty');
    text(right + 500, y + 487, difficulty.health + '% enemy health', 19, gold, 'right');
    difficulties.forEach((mode, i) =>
      button(
        right + 127 * i,
        y + 516,
        119,
        62,
        mode.name,
        () => (difficulty = mode),
        mode === difficulty ? 'active' : 'normal',
        20
      )
    );
    text(right + 250, y + 622, maps[destination].name + '   ·   ' + difficulty.name, 22, cream, 'center');
    button(right, y + 657, 500, 70, 'Start map', () => requestMap(destination, difficulty), 'primary', 25);
  }
  function modal() {
    const w = panel === 'maps' ? 1152 : panel === 'forecast' ? 1040 : 790;
    const h = { maps: 764, forecast: 720, settings: 544, help: 612, confirm: 318, results: 388 }[panel];
    const x = (1672 - w) / 2,
      y = (height - h) / 2,
      l = x + 36,
      r = x + w - 36;
    const won = run?.phase === 'won';
    targets = [];
    screen.rect(0, 0, 1672, height, '#000806bb');
    box(x, y, w, h, '#091915fc', '#967e50', 20);
    const heading = {
      maps: 'Campaign',
      forecast: 'Wave forecast',
      settings: 'Settings',
      help: 'Protect the eggs',
      confirm: destination === run?.mapId ? 'Restart this map?' : 'Enter ' + maps[destination].name + '?',
      results: won ? (run.hp === 100 ? 'A perfect defense' : 'The eggs are safe') : 'The nest has fallen',
    }[panel];
    caption(
      l,
      y + 36,
      home || panel === 'maps' ? 'The Last Moth' : run.map.name + '   ·   ' + run.difficulty.name
    );
    title(l, y + 82, heading, 41);
    button(r - 48, y + 28, 48, 48, '×', back, 'normal', 27);
    if (panel === 'maps') campaign(l, y);
    else if (panel === 'forecast') {
      run.map.waves.forEach((wave, i) =>
        button(
          l + (i % 10) * 97,
          y + 133 + 55 * Math.floor(i / 10),
          90,
          48,
          pad(i + 1),
          () => (forecast = i),
          i === forecast ? 'active' : 'normal'
        )
      );
      const wave = run.map.waves[forecast];
      const counts = run.map.entrances.map(
        (door, i) => String.fromCharCode(i + 65) + ' × ' + wave.wave.filter((o) => o.door === i).length
      );
      text(l, y + 282, wave.title, 25, gold, 'left', true);
      text(r, y + 282, counts.join('   ·   ') + '       ' + wave.budget + ' gold', 19, pale, 'right');
      wave.roster.forEach((p, i) => {
        let b = y + 318 + i * 73;
        screen.rect(l, b, w - 72, 1, edge);
        screen.sprite(p.sprite, l + 35, b + 36, 71);
        text(l + 87, b + 23, p.size + ' × ' + p.name, 20, cream, 'left', true);
        text(
          l + 87,
          b + 51,
          p.hp + ' health   ·   ' + p.speed + ' tiles/s   ·   ' + p.harm + ' nest damage',
          17,
          pale
        );
        let right = r;
        for (const [id, n] of Object.entries(p.resist)) {
          if (+id > run.map.forms) continue;
          text(
            right,
            b + 36,
            towers[id].name + (+id === 6 ? ' slow' : '') + ' −' + percent(n),
            17,
            red,
            'right'
          );
          screen.sprite(+id, right - 173, b + 36, 48);
          right -= 212;
        }
      });
    } else if (panel === 'help') {
      const entries = [
        [
          'Shape the lane',
          'Hover over a square to preview the gold route. Click to plant. Keep every entrance connected to the eggs.',
        ],
        [
          'Grow your towers',
          'Click a bud to choose its permanent form. Upgrade it four times. Towers can shoot across other towers.',
        ],
        [
          'Protect the nest',
          'Kills pay gold immediately. Leaks deal full damage and pay at wave end. Pause to upgrade during combat.',
        ],
        [
          'Plan ahead',
          'Undo freely until the next wave. Selling returns 70% of committed gold plus everything spent this turn.',
        ],
      ];
      entries.forEach(([name, desc], i) => {
        text(l, y + 142 + i * 100, name, 21, gold, 'left', true);
        wrap(l, y + 162 + i * 100, w - 72, desc);
      });
      text(
        l,
        y + 546,
        'Space   Start / pause       1, 2, 4   Speed       Z   Undo       W   Waves',
        18,
        cream
      );
      text(l, y + 575, 'F   Fullscreen       M   Sound       Esc   Close       ?   Help', 18, cream);
    } else if (panel === 'settings') {
      text(l, y + 144, 'Game updates   ·   Linux   ·   ' + desktop.version(), 21, pale);
      const busy = desktop.updating(),
        ready = desktop.ready();
      ['stable', 'experimental'].forEach((value, i) =>
        button(
          l + i * 367,
          y + 190,
          351,
          65,
          i ? 'Experimental  ·  main' : 'Stable  ·  Releases',
          busy || ready
            ? null
            : () => {
                channel = value;
                desktop.store('channel', value);
              },
          channel === value ? 'active' : 'normal',
          21
        )
      );
      wrap(
        l,
        y + 280,
        w - 72,
        channel === 'stable'
          ? 'Download the latest stable Linux release. Updates install in your app launcher and keep your scores.'
          : 'Build and install the latest code on main. This needs Git and the build tools listed in the README.'
      );
      wrap(l, y + 365, w - 72, desktop.status(), 19, gold);
      button(l, y + 449, 190, 58, sound ? 'Sound on' : 'Sound off', mute);
      button(l + 204, y + 449, 190, 58, 'Fullscreen', () => desktop.fullscreen());
      button(
        r - 300,
        y + 449,
        300,
        58,
        busy ? 'Updating…' : ready ? 'Installed' : 'Update now',
        busy || ready ? null : () => desktop.download(channel),
        'primary',
        21
      );
    } else if (panel === 'confirm') {
      text(l, y + 151, 'This ends the current run. Your best scores stay saved.', 21, pale);
      button(l, y + 216, 300, 62, 'Keep playing', back);
      button(
        r - 300,
        y + 216,
        300,
        62,
        destination === run.mapId ? 'Restart' : 'Change map',
        () => load(destination, difficulty),
        'primary'
      );
    } else {
      title(l, y + 168, won ? run.hp + '% nest health' : 'Wave ' + (run.waveIndex + 1) + ' of 20', 42);
      text(
        l,
        y + 234,
        won
          ? 'Personal best   ·   ' + score(run.mapId, run.difficulty) + '%'
          : 'Try a new bend or a different combination.',
        21,
        pale
      );
      button(l, y + 290, 207, 58, 'Campaign', () => show('maps'));
      button(l + 220, y + 290, 212, 58, 'Play again', () => load(run.mapId), 'active');
      if (won && run.mapId + 1 < maps.length)
        button(r - 267, y + 290, 267, 58, 'Next map', () => load(run.mapId + 1), 'primary');
    }
  }
  function tooltip() {
    let message = until > time ? notice : '';
    const door = run.map.entrances.indexOf(hover);
    if (door >= 0)
      message =
        'Entrance ' + String.fromCharCode(65 + door) + '   ·   ' + (run.paths[door].length - 1) + ' steps';
    if (hover === gate) message = 'Nest   ·   ' + run.hp + '% health';
    if (run.phase === 'plan' && run.previews.has(hover)) {
      const paths = run.previews.get(hover);
      if (!paths) message = 'Keep a path open from every entrance';
      else if (run.gold < 10) message = 'A bud costs 10 gold';
      else if (paths !== run.paths)
        message = paths
          .map((path, i) =>
            path.length === run.paths[i].length
              ? ''
              : String.fromCharCode(65 + i) +
                '   ' +
                (run.paths[i].length - 1) +
                ' → ' +
                (path.length - 1) +
                ' steps'
          )
          .filter(Boolean)
          .join('     ');
    }
    const t = run.plants.get(hover);
    if (t)
      message = towers[t.type].name + (t.type ? '   ·   Level ' + (t.level + 1) : '') + '     ' + describe(t);
    if (message) {
      const w = Math.min(900, message.length * 11 + 60);
      box((1672 - w) / 2, 103, w, 44, '#07130ff5', edge);
      text(836, 125, message, 18, cream, 'center', false, w - 24);
    }
  }
  function frame(dt, h) {
    time += dt;
    height = h;
    if (desktop.ready() && fresh() && desktop.restart(home ? -1 : run.mapId, run?.difficulty.name || ''))
      return false;
    targets = [];
    if (home) {
      forest.ambience(time);
      screen.translate(0, -(height - 941) / 2);
      if (panel) modal();
      else titleScreen();
      return false;
    }
    const motion = run.phase === 'pause' ? 0 : dt * (run.phase === 'fight' ? speed : 1);
    simulate(motion);
    if (dirty) {
      forest.paint(run, hover, selected);
      dirty = false;
    }
    screen.overlay(board);
    forest.frame(run, time, motion);
    screen.translate(0, -(height - 941) / 2);
    hud();
    if (run.plants.has(selected)) inspector(run.plants.get(selected));
    if (panel) modal();
    else tooltip();
    return run.phase === 'fight';
  }
  function check() {
    const id = cell(10, 4);
    pointer(874, 383 + (height - 941) / 2, true);
    if (!run.plants.has(id) || run.gold !== 40) throw Error('Planting failed');
    select(id);
    buy(1);
    advance();
  }
  function checkPause() {
    if (run.phase !== 'pause' || !run.upgrade(selected, 1)) throw Error('Pause or upgrade failed');
    advance();
    simulate(60);
    if (run.waveIndex !== 1 || run.hp !== 100 || run.gold !== 26) throw Error('Unexpected wave result');
    show('forecast');
  }
  return {
    load: (id, name) => load(id, difficultyNamed(name)),
    frame,
    key,
    pointer,
    blur,
    check,
    checkPause,
    updates: () => show('settings'),
  };
})();
