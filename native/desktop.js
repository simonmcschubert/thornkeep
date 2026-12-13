// The native client is an immediate-mode interface. Drawing a button registers
// its exact hit area for the next pointer event, in artwork coordinates.
(() => {
  'use strict';
  const {
    Run,
    maps,
    towers,
    x,
    y,
    stats,
    describe,
    upgradeLabel,
    upgradeChange,
    step,
    cell,
    difficulties,
    normal,
    difficultyNamed,
  } = Thornkeep;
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
    inspectorView = '',
    hover = -1,
    hoverError,
    previewForm = 0,
    dirty = true,
    home = true,
    menuIndex = 0,
    panel = '',
    forecast = 0,
    destination = 0,
    difficulty = normal;
  let setup,
    setupTab = 0,
    focus = -1;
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
  function area(x, y, w, h, action, form = 0) {
    targets.push({ x, y, w, h, action, form });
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
  function clearHover() {
    hover = -1;
    previewForm = 0;
    dirty = true;
  }
  function select(id) {
    selected = id;
    inspectorView = '';
    clearHover();
  }
  function restart(source, mode) {
    return source?.custom
      ? desktop.restart(-1, '', JSON.stringify(source.custom))
      : desktop.restart(source, mode?.name || '');
  }
  function load(id, mode = run?.difficulty || normal) {
    if (!id?.custom && (!maps[id] || !unlocked(id))) id = 0;
    if (desktop.ready() && restart(id, mode)) return;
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
    clearHover();
    if (name === 'custom') {
      setup = new Custom.Setup(run?.custom);
      setupTab = 0;
      focus = -1;
    }
    if (name === 'forecast') forecast = run.waveIndex;
    if (name === 'maps') {
      destination = run?.mapId || 0;
      difficulty = run?.difficulty || normal;
    }
  }
  function menu() {
    select(-1);
    show('');
    home = true;
    menuIndex = 0;
  }
  function back(openMenu = false) {
    if (panel === 'confirm') home = false;
    if (panel) show('');
    else if (home && run) {
      home = false;
      targets = [];
    } else if (!home && selected !== -1) select(-1);
    else if (!home && openMenu) menu();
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
    if (run.garden?.choices.length) return show('garden');
    if (run.active) run.pause();
    else if (!run.start()) {
      show('results');
      return;
    }
    elapsed = 0;
    dirty = true;
    if (!run.plants.has(hover)) hover = -1;
    tone(330);
  }
  function changeWave() {
    dirty = true;
    forest.clear();
    if (run.phase === 'plan') {
      notify(
        'Wave ' +
          run.waveIndex +
          ' cleared' +
          (run.paidLater ? '   ·   ' + run.paidLater + ' delayed gold' : '')
      );
      tone(659);
      if (run.garden?.choices.length) show('garden');
      else if (run.garden?.lastPick) notify('New mutation   ·   ' + run.garden.lastPick.title);
    } else {
      select(-1);
      if (run.phase === 'won') {
        if (!run.custom) {
          const best = Math.max(run.hp, score(run.mapId, run.difficulty));
          desktop.store(scoreKey(run.mapId, run.difficulty), String(best));
        }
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
    if (inspectorView === 'choices') {
      inspectorView = '';
      previewForm = 0;
    }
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
    if (k === 'escape') return back(true);
    if (k === 'f') desktop.fullscreen();
    if (k === 'm') mute();
    if (panel === 'garden' && ['1', '2', '3'].includes(k)) {
      const choice = run.garden.choices[Number(k) - 1];
      if (choice) pickMutation(choice);
      return;
    }
    if (panel === 'custom') {
      if (k === ' ' || k === 'enter') {
        if (k === ' ' || focus < 0) requestMap(setup.build());
        else targets[focus]?.action?.();
      } else if (targets.length && ['up', 'down', 'left', 'right'].includes(k)) {
        const delta = k === 'up' || k === 'left' ? -1 : 1;
        if (focus < 0) focus = delta === 1 ? 0 : targets.length;
        focus = (focus + delta + targets.length) % targets.length;
      }
      return;
    }
    if (panel === 'forecast' && (k === 'left' || k === 'right'))
      forecast = Math.max(0, Math.min(run.map.waves.length - 1, forecast + (k === 'left' ? -1 : 1)));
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
    if (k === 'u') {
      const t = run.plants.get(hover) || run.plants.get(selected);
      if (!t) return;
      select(t.id);
      if (t.type) buy(t.type);
      else inspectorView = 'choices';
    }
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
    const at = hit || panel || home ? -1 : forest.pick(px, py - (height - 941) / 2, run.map);
    const form = hit?.form || 0;
    if (at !== hover || form !== previewForm) {
      hover = at;
      previewForm = form;
      dirty = true;
    }
    if (hit) {
      if (panel === 'custom') focus = -1;
      if (home && !panel) menuIndex = targets.indexOf(hit);
      if (click && hit.action) hit.action();
      return !!hit.action;
    }
    if (panel || home) return false;
    const tower = run.plants.has(at);
    const placement = selected === -1 ? run.placement(at) : null;
    if (click) {
      if (tower) select(selected === at ? -1 : at);
      else if (selected !== -1) select(-1);
      else {
        clearHover();
        if (placement?.error) notify(placement.error);
        else if (placement && run.plant(at)) {
          hover = at;
          grow(at);
        }
      }
    }
    return tower || !!placement;
  }
  function diamond(cx, cy, rx, ry) {
    screen.line(
      [
        [cx - rx, cy],
        [cx, cy - ry],
        [cx + rx, cy],
        [cx, cy + ry],
        [cx - rx, cy],
      ],
      gold,
      2
    );
  }
  function planningBar() {
    const roster = run.wave.roster;
    const canUndo = run.history.length > 0;
    const hint = selected === -1 ? 248 : 0;
    const width = roster.length * 82 + hint + 10 + (canUndo ? 130 : 0) + (run.garden ? 184 : 0);
    const left = selected === -1 ? 836 - width / 2 : 12;
    const split = left + roster.length * 82 + 10;
    area(left, 14, width, 60, null);
    box(left, 14, width, 60, '#0b211df5', '#90794d', 12);
    roster.forEach((unit, i) => {
      const cx = left + 36 + i * 82;
      screen.sprite(unit.sprite, cx, 44, 49);
      text(cx + 24, 44, unit.size, 21, cream, 'left', true);
    });
    if (hint) {
      screen.rect(split, 27, 1, 34, edge);
      screen.sprite(0, split + 36, 44, 50);
      text(split + 64, 44, 'Bud · ' + towers[0].cost + ' gold', 21, gold, 'left', true);
    }
    if (canUndo) button(split + hint, 21, 120, 46, 'Undo  Z', undo, 'normal', 21);
    if (run.garden)
      button(
        split + hint + (canUndo ? 130 : 0),
        21,
        174,
        46,
        run.garden.choices.length ? 'Pick mutation' : 'Garden',
        () => show('garden'),
        'active',
        19
      );
  }
  function hud() {
    const planning = run.phase === 'plan',
      fighting = run.phase === 'fight';
    if (inspectorView !== 'choices') {
      if (planning) planningBar();
      else if (run.phase === 'pause') {
        const cx = selected === -1 ? 836 : 106;
        box(cx - 84, 19, 168, 48, '#071712ed', '#90794d');
        text(cx, 43, 'PAUSED', 21, gold, 'center', true);
      }
    }

    // Keep the dock below the southern burrows, with fixed targets as the wave changes.
    const cy = height - 46;
    area(218, cy - 38, 1236, 76, null);
    box(218, cy - 38, 1236, 76, '#0b211df7', '#b69a62', 14);
    for (const x of [218, 1454]) {
      diamond(x, cy, 7, 7);
      screen.oval(x, cy, 3, 3, gold);
    }
    for (const x of [385, 647]) screen.rect(x, cy - 19, 1.5, 38, edge);

    const overMenu = area(230, cy - 28, 147, 56, menu);
    if (overMenu) box(230, cy - 28, 147, 56, moss, gold);
    for (const dy of [-8, 0, 8]) screen.rect(250, cy + dy - 1.5, 23, 3, gold);
    text(286, cy, 'Menu', 25, overMenu ? gold : cream);

    const overWave = area(393, cy - 28, 246, 56, () => show('forecast'));
    if (overWave) box(393, cy - 28, 246, 56, moss, gold);
    const wave = 'Wave ' + pad(run.waveIndex + 1) + ' / ' + run.map.waves.length;
    text(
      502,
      cy,
      wave,
      run.map.waves.length >= 100 ? 24 : 28,
      overWave ? gold : cream,
      'center',
      false,
      210,
      true
    );
    screen.line(
      [
        [607, cy + 3],
        [614, cy - 4],
        [621, cy + 3],
      ],
      gold,
      2.5
    );

    text(682, cy, '♥', 31, red, 'center');
    const danger = run.hp <= run.maxHp * 0.35;
    text(706, cy, run.healthLabel, run.custom ? 24 : 27, danger ? red : cream, 'left', true);
    screen.ring(852, cy, 12, 12, gold, 2.5, false);
    diamond(852, cy, 4, 6);
    text(876, cy, run.gold, 26, gold, 'left', true);

    const overSpeed = area(973, cy - 28, 103, 56, () => (speed = speed === 4 ? 1 : speed * 2));
    box(973, cy - 28, 103, 56, overSpeed ? '#394335' : moss, overSpeed ? gold : edge, 9);
    for (const x of [991, 1002])
      screen.line(
        [
          [x, cy - 7],
          [x + 7, cy],
          [x, cy + 7],
        ],
        gold,
        3
      );
    text(1040, cy, speed + '×', 25, gold, 'center', true);

    button(
      1088,
      cy - 28,
      140,
      56,
      run.autoStart ? 'Auto on' : 'Auto off',
      () => run.toggleAutoStart(),
      run.autoStart ? 'active' : 'normal',
      23
    );
    const overStart = area(1240, cy - 28, 204, 56, advance);
    box(1240, cy - 28, 204, 56, overStart ? '#fff1c1' : gold, '#ffeec5', 9);
    const mark = planning ? 1256 : fighting ? 1278 : 1268;
    if (fighting) {
      screen.rect(mark, cy - 9, 5, 18, dark);
      screen.rect(mark + 10, cy - 9, 5, 18, dark);
    } else {
      screen.line(
        [
          [mark, cy - 9],
          [mark + 14, cy],
          [mark, cy + 9],
          [mark, cy - 9],
        ],
        dark,
        3
      );
    }
    text(1356, cy, run.waveAction, 24, dark, 'center', true);
  }
  function choices(t) {
    const graft = !!t.type;
    const ids = graft ? run.garden.partners(t) : run.forms;
    const stride = Math.min(224, Math.floor(1536 / ids.length));
    const width = ids.length * stride + 116;
    const left = 836 - width / 2;
    area(left, 9, width, 70, null);
    box(left, 9, width, 70, '#0b211df7', '#b69a62', 12);
    ids.forEach((id, i) => {
      const k = towers[id],
        a = left + 8 + i * stride;
      const enabled = graft || run.gold >= k.cost;
      const choose = () => {
        if (!graft) buy(id);
        else if (run.graft(t.id, id)) grow(t.id);
      };
      const over = area(a, 16, stride - 6, 56, enabled ? choose : null, id);
      box(a, 16, stride - 6, 56, over ? moss : '#10241f', over ? gold : edge, 8);
      screen.sprite(k.sprite, a + 21, 44, 40);
      text(a + 39, 33, k.name, 15, enabled ? cream : dim, 'left', true, stride - 48);
      text(a + 39, 56, graft ? 'Free' : k.cost + ' g', 17, enabled ? gold : dim);
    });
    button(left + width - 104, 16, 96, 56, 'Back', () => select(t.id));
    const preview = towers[previewForm];
    if (graft) {
      box(436, 87, 800, 62, '#07130ff5', edge);
      caption(454, 105, 'Choose one free graft');
      text(454, 131, previewForm ? Garden.traits[previewForm] : 'Hover to see the trait.', 19);
    } else {
      box(36, 87, 1600, 62, '#07130ff5', edge);
      text(
        836,
        105,
        previewForm ? preview.info : 'Hover to see reach. Your choice is permanent.',
        19,
        pale,
        'center'
      );
      text(836, 131, describe(stats(previewForm)).join('  ·  '), 19, gold, 'center');
    }
  }
  function inspector(t) {
    if (inspectorView === 'choices') return choices(t);
    const kind = towers[t.type];
    const sell = run.phase === 'plan' && run.selling;
    const graft = run.garden?.partners(t).length;
    const cost = run.price(t.id, t.type);
    const next = t.type && isFinite(cost);
    const details = inspectorView === 'details';

    // Sell extends the strip on the right so Upgrade never moves between waves.
    const width = sell ? 1056 : 910;
    area(600, 9, width, 70, null);
    box(600, 9, width, 70, '#0b211df7', '#b69a62', 12);
    screen.sprite(kind.sprite, 636, 44, 62);
    caption(673, 30, t.type ? 'Level ' + (t.level + 1) + ' / 5' : 'Basic tower');
    title(673, 55, kind.name, 24);
    button(
      809,
      18,
      93,
      52,
      'Details',
      () => {
        inspectorView = details ? '' : 'details';
      },
      details ? 'active' : 'normal'
    );
    if (next) {
      caption(916, 30, graft && t.level === 3 ? 'Level 5 · Skill' : upgradeLabel(t));
      text(916, 55, upgradeChange(t), graft ? 17 : 20, cream, 'left', true, graft ? 196 : 286);
    } else if (!t.type) text(916, 44, 'Pick a permanent form', 20, gold);
    else text(916, 44, 'Fully grown', 20, gold);
    const pick = () => {
      inspectorView = 'choices';
    };
    if (graft) button(1118, 18, 88, 52, 'Graft', pick, 'active');
    if (!t.type) button(1216, 18, 198, 52, 'Choose form', pick, 'primary', 21);
    else if (next)
      button(
        1216,
        18,
        198,
        52,
        'Upgrade ' + cost + 'g (U)',
        cost <= run.gold ? () => buy(t.type) : null,
        'primary',
        18
      );
    button(1424, 18, 78, 52, 'Esc  ×', () => select(-1));
    if (sell)
      button(
        1512,
        18,
        136,
        52,
        'Sell +' + run.refund(t.id) + ' gold',
        () => {
          run.sell(t.id);
          select(-1);
          tone(247);
        },
        'normal',
        15
      );
    if (!details) return;
    box(16, 85, 1640, 68, '#07130ff5', edge);
    const bonus = run.haste(t);
    caption(32, 99, t.graft ? 'Grafted with ' + towers[t.graft].name : kind.name);
    wrap(32, 111, 616, t.graft ? Garden.traits[t.graft] : kind.info, 16);
    function column(a, name, plant) {
      caption(a, 99, name);
      describe(plant).forEach((line, i) => text(a, 120 + i * 21, line, 17, i ? gold : cream));
    }
    column(670, bonus ? 'Current   ·   Attack speed +' + percent(bonus) : 'Current', t);
    if (next) column(1165, upgradeLabel(t), stats(t.type, t.level + 1));
  }
  function menuItems() {
    const items = [
      ['Campaign', () => show('maps')],
      ['Custom Game', () => show('custom')],
      ['Settings', () => show('settings')],
      ['Help', () => show('help')],
      ['Quit game', () => desktop.quit()],
    ];
    if (run) items.unshift(['Back to game', back], ['Restart', () => requestMap(run.source, run.difficulty)]);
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
    const subtitle = run ? run.map.name + '   ·   ' + run.difficulty.name : 'T H E   L A S T   M O T H';
    text(cx, cy - 88, subtitle, 22, gold, 'center', true);
    const items = menuItems();
    const top = cy - (run ? 57 : 26);
    const spacing = run ? 72 : 93;
    const h = run ? 62 : 70;
    items.forEach(([label, action], i) => {
      const y = top + i * spacing;
      area(cx - 226, y, 452, h, action);
      const focus = i === menuIndex;
      const middle = y + h / 2;
      if (focus) screen.glow(cx, middle, 280, '#ffbb382e');
      box(cx - 226, y, 452, h, focus ? gold : '#081c19ed', focus ? cream : '#99845a', 5);
      if (focus) screen.outline(cx - 220, y + 6, 440, h - 12, '#9d6b31', 1.5);
      text(cx, middle, label, 36, focus ? dark : cream, 'center', false, 0, true);
      if (focus) {
        for (const sign of [-1, 1]) {
          const x = cx + sign * 254;
          diamond(x, middle, 10, 9);
          screen.oval(x, middle, 3, 3, gold);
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
  function custom(l, y, r) {
    const s = setup.settings;
    const right = r - 500;
    const width = right - l - 42;
    const tab = (value) => {
      setupTab = value;
      focus = -1;
    };
    button(r - 252, y + 28, 186, 48, 'Reset defaults', () => setup.preset());
    const names = Object.keys(Custom.presets);
    const stride = (r - l + 10) / names.length;
    names.forEach((name, i) =>
      button(
        l + i * stride,
        y + 121,
        stride - 10,
        56,
        name,
        () => setup.preset(name),
        setup.presetName === name ? 'active' : 'normal',
        21
      )
    );
    const garden = setupTab === 2,
      advanced = setupTab === 1;
    const tabs = ['Basic', 'Advanced', 'Garden'];
    tabs.forEach((label, i) =>
      button(
        l + (i * (width + 9)) / 3,
        y + 203,
        (width - 18) / 3,
        50,
        label,
        () => tab(i),
        setupTab === i ? 'active' : 'normal',
        21
      )
    );
    if (garden) {
      const size = (width + 10) / 3;
      Garden.modes.forEach((name, i) =>
        button(
          l + (i % 3) * size,
          y + 271 + Math.floor(i / 3) * 53,
          size - 10,
          46,
          name,
          () => setup.mode(name),
          Garden.name(s) === name ? 'active' : 'normal',
          19
        )
      );
    }
    const rows = garden ? Garden.options : advanced ? Custom.advanced : Custom.basic;
    rows.forEach(([key, name, values], row) => {
      const top = garden ? y + 391 + row * 55 : y + 270 + row * (advanced ? 47 : 107);
      const left = l + (setupTab ? 232 : 0);
      const step = (l + width - left + 6) / values.length;
      text(l, top + (setupTab ? 20 : 14), name, 19, pale, 'left', true);
      values.forEach((value, i) =>
        button(
          left + step * i,
          top + (setupTab ? 0 : 37),
          step - 6,
          setupTab ? 40 : 55,
          Custom.label(key, value),
          () => setup.set(key, value),
          s[key] === value ? 'active' : 'normal',
          setupTab ? 18 : 20
        )
      );
    });
    if (garden) {
      const lines = Garden.rules.filter(([key]) => s[key] !== 'Off').map(([key]) => Garden.descriptions[key]);
      if (!lines.length)
        lines.push('Pick a garden mode or combine individual rules. Classic turns them all off.');
      lines.forEach((line, i) => text(l, y + 690 + i * 34, line, 16, pale, 'left', false, width));
    }
    if (advanced) {
      text(l, y + 618, 'Available towers', 19, pale, 'left', true);
      text(l + width, y + 618, 'Keep at least one form', 18, pale, 'right');
      const step = (width + 8) / 4;
      towers.slice(1).forEach((tower, i) => {
        const a = l + (i % 4) * step,
          b = y + 643 + Math.floor(i / 4) * 58;
        const enabled = s.towers.includes(tower.id);
        const over = area(a, b, step - 8, 50, () => setup.toggle(tower.id));
        box(a, b, step - 8, 50, enabled ? '#3b3625' : over ? moss : dark, enabled || over ? gold : edge);
        screen.sprite(tower.sprite, a + 30, b + 25, 50);
        text(a + 61, b + 25, tower.name, 19, enabled ? gold : dim, 'left', enabled);
      });
    }
    caption(right, y + 225, 'Opening routes');
    text(r, y + 225, s.entrances + (s.entrances === 1 ? ' entrance' : ' entrances'), 19, pale, 'right');
    previewMap(screen, setup.preview, right, y + 254);
    screen.outline(right, y + 254, 500, 260, edge, 1.5);
    button(right, y + 527, 500, 52, 'Randomize map', () => setup.reroll());
    const [rules, start] = setup.summary;
    text(right + 250, y + 627, rules.join('   ·   '), 22, cream, 'center', true);
    text(right + 250, y + 665, start.join('   ·   '), 20, pale, 'center');
    text(right + 250, y + 704, 'Garden   ·   ' + Garden.name(s), 18, gold, 'center', true);
    button(right, y + 738, 500, 71, 'Start game', () => requestMap(setup.build()), 'primary', 25);
    const current = targets[focus];
    if (current) screen.outline(current.x + 4, current.y + 4, current.w - 8, current.h - 8, cream, 2);
  }
  function pickMutation(card) {
    if (run.garden.choose(card.id)) {
      show('');
      notify('New mutation   ·   ' + card.title);
      tone(659);
    }
  }
  function gardenPanel(l, y, r) {
    const choices = run.garden.choices;
    if (choices.length) {
      text(l, y + 141, 'Choose one for the rest of this run. Press 1, 2 or 3 to pick.', 21, pale);
      choices.forEach((card, i) => {
        const top = y + 181 + i * 113;
        const over = area(l, top, r - l, 99, () => pickMutation(card));
        box(l, top, r - l, 99, over ? moss : dark, over ? gold : edge);
        screen.sprite(card.form || [7, 5, 6][i], l + 55, top + 49, 88);
        text(l + 111, top + 30, i + 1 + '   ' + card.title, 23, gold, 'left', true);
        text(l + 111, top + 67, card.info, 19, cream, 'left', false, r - l - 125);
      });
    } else {
      run.garden.notes.forEach(({ title, info }, i) => {
        const a = l + (i % 2) * 650,
          b = y + 133 + Math.floor(i / 2) * 87;
        text(a, b, title, 19, gold, 'left', true);
        wrap(a, b + 17, 615, info, 17);
      });
    }
  }
  function modal() {
    const w =
      panel === 'garden'
        ? 1380
        : panel === 'custom'
          ? 1440
          : panel === 'maps'
            ? 1152
            : panel === 'forecast'
              ? 1200
              : 790;
    const h = {
      garden: run?.garden?.choices.length ? 544 : 158 + 87 * Math.ceil((run?.garden?.notes.length || 0) / 2),
      custom: 844,
      maps: 764,
      forecast: 720,
      settings: 544,
      help: 612,
      confirm: 318,
      results: 388,
    }[panel];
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
      custom: 'Custom Game',
      garden: run?.garden?.choices.length ? 'Choose a mutation' : 'Your garden',
      forecast: 'Wave forecast',
      settings: 'Settings',
      help: 'Protect the eggs',
      confirm:
        destination === run?.source
          ? 'Restart this map?'
          : destination?.custom
            ? 'Start a custom game?'
            : 'Enter ' + maps[destination].name + '?',
      results: won
        ? run.hp === run.maxHp
          ? 'A perfect defense'
          : 'The eggs are safe'
        : 'The nest has fallen',
    }[panel];
    caption(
      l,
      y + 36,
      home || panel === 'maps' || panel === 'custom'
        ? 'The Last Moth'
        : run.map.name + '   ·   ' + run.difficulty.name
    );
    title(l, y + 82, heading, 41);
    button(r - 48, y + 28, 48, 48, '×', back, 'normal', 27);
    if (panel === 'maps') campaign(l, y);
    else if (panel === 'custom') custom(l, y, r);
    else if (panel === 'garden') gardenPanel(l, y, r);
    else if (panel === 'forecast') {
      const first = Math.floor(forecast / 20) * 20;
      const total = run.map.waves.length;
      if (total > 20) {
        button(r - 390, y + 50, 124, 48, 'Previous', first ? () => (forecast = first - 20) : null);
        text(r - 197, y + 74, first + 1 + '–' + Math.min(total, first + 20), 19, pale, 'center');
        button(r - 130, y + 50, 74, 48, 'Next', first + 20 < total ? () => (forecast = first + 20) : null);
      }
      for (let i = first; i < Math.min(total, first + 20); i++)
        button(
          l + (i % 10) * 113,
          y + 133 + 55 * Math.floor((i - first) / 10),
          106,
          48,
          pad(i + 1),
          () => (forecast = i),
          i === forecast ? 'active' : 'normal'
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
          if (!run.forms.includes(+id)) continue;
          text(right, b + 36, towers[id].name + ' −' + percent(n), 17, red, 'right');
          screen.sprite(towers[id].sprite, right - 173, b + 36, 48);
          right -= 212;
        }
      });
    } else if (panel === 'help') {
      const entries = [
        [
          'Shape the lane',
          'Plant even during combat or pause. Enemies reroute immediately. Leave every enemy and entrance a path to the eggs.',
        ],
        [
          'Grow your towers',
          'Hover a tower and press U to upgrade or choose a form. Levels 3 and 5 boost its skill. Right-click or Esc closes the strip.',
        ],
        [
          'Protect the nest',
          'Kills pay gold immediately. Leaks deal full damage and pay at wave end. Auto starts the next wave after five seconds.',
        ],
        [
          'Plan ahead',
          run?.selling === 0
            ? 'Undo freely until the next wave. Tower selling is disabled.'
            : 'Undo freely until the next wave. Selling refunds ' +
              (run?.selling ?? 100) +
              '% of the tower and upgrade costs.',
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
        destination === run.source ? 'Restart' : 'Change map',
        () => load(destination, difficulty),
        'primary'
      );
    } else {
      title(
        l,
        y + 168,
        won
          ? run.healthLabel + ' nest health'
          : 'Wave ' + (run.waveIndex + 1) + ' of ' + run.map.waves.length,
        42
      );
      if (run.custom) {
        text(
          l,
          y + 234,
          won
            ? 'All ' + run.map.waves.length + ' waves cleared.'
            : 'Try a new bend or a different combination.',
          21,
          pale
        );
        button(l, y + 290, 207, 58, 'Edit settings', () => show('custom'));
        button(l + 220, y + 290, 212, 58, 'Play again', () => load(run.source), 'active');
        button(
          r - 267,
          y + 290,
          267,
          58,
          'New map',
          () => {
            show('custom');
            setup.reroll();
          },
          'primary'
        );
        return;
      }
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
    if (hover === run.map.gate) message = 'Nest   ·   ' + run.healthLabel + ' health';
    if (selected === -1 && (run.phase === 'plan' || run.active) && run.previews.has(hover)) {
      const paths = run.previews.get(hover);
      if (hoverError) message = hoverError;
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
    if (t && t.id !== selected) {
      const cost = run.price(t.id, t.type);
      const action = !t.type
        ? 'U   Choose form'
        : isFinite(cost)
          ? 'U   Upgrade ' + cost + ' gold'
          : 'Fully grown';
      message =
        towers[t.type].name +
        (t.type ? '   ·   Level ' + (t.level + 1) : '') +
        '     ' +
        describe(t).join(' · ') +
        '     ' +
        action;
    }
    if (message) {
      const w = Math.min(1300, message.length * 11 + 60);
      box((1672 - w) / 2, 103, w, 44, '#07130ff5', edge);
      text(836, 125, message, 18, cream, 'center', false, w - 24);
    }
  }
  function frame(dt, h, focused = true) {
    time += dt;
    height = h;
    if (desktop.ready() && fresh() && panel !== 'custom' && restart(run?.source ?? -1, run?.difficulty))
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
    if (focused && !panel && run.advanceCountdown(dt)) advance();
    else simulate(motion);
    const error = selected === -1 ? run.placement(hover)?.error : undefined;
    if (dirty || error !== hoverError) {
      hoverError = error;
      forest.paint(run, hover, selected, previewForm);
      dirty = false;
    }
    screen.overlay(board);
    forest.frame(run, time, motion);
    screen.translate(0, -(height - 941) / 2);
    hud();
    if (run.plants.has(selected)) inspector(run.plants.get(selected));
    if (panel) modal();
    else if (!inspectorView) tooltip();
    return run.phase === 'fight';
  }
  function check() {
    const id = cell(10, 4);
    const [px, py] = forest.center(id);
    pointer(px, py + (height - 941) / 2, true);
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
    atMenu: () => home,
    load: (id, name) => load(id, difficultyNamed(name)),
    loadCustom(raw) {
      let settings;
      try {
        settings = JSON.parse(raw);
      } catch (error) {
        return;
      }
      const map = Custom.restore(settings);
      if (map) load(map);
    },
    frame,
    key,
    back,
    pointer,
    blur,
    check,
    checkPause,
    updates: () => show('settings'),
  };
})();
