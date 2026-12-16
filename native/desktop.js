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
    lives,
    upgradeLabel,
    upgradeChange,
    branches,
    branchInfo,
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
  const { basic, modes, pages, Progress, Selection, byId } = CampaignModes;
  const scoreKey = (id, difficulty, i) =>
    'score/' + (id === basic.id ? '' : id + '/') + (difficulty === normal ? '' : difficulty.name + '/') + i;
  const progress = new Progress(
    (id, difficulty) => maps.map((_, i) => Number(desktop.setting(scoreKey(id, difficulty, i), '0'))),
    (id, difficulty, scores, i) => desktop.store(scoreKey(id, difficulty, i), String(scores[i]))
  );
  let run,
    speed = 1,
    time = 0,
    lastSound = 0;
  let controls,
    hover = -1,
    hoverError,
    dirty = true,
    home = true,
    menuIndex = 0,
    panel = '',
    forecast = 0,
    selection,
    pending;
  let setup,
    report,
    previousPanel,
    setupTab = 0,
    section = '',
    focus = -1;
  const visibleRows = 8;
  let scrollRow = 0, scrollBar, dragOffset;
  let mouseX = -1,
    mouseY = -1,
    height = 941,
    targets = [],
    notice = '',
    until = 0;
  let sound = desktop.setting('sound', 'on') === 'on',
    channel = desktop.setting('channel', 'stable');
  function chooseLandscape(id, save = true) {
    const previous = forest.landscape;
    forest.setLandscape(id);
    if (previous === forest.landscape) return;
    board.backdrop(forest.landscape.id);
    if (save) desktop.store('landscape', forest.landscape.id);
    dirty = true;
  }
  chooseLandscape(desktop.setting('landscape', forest.landscape.id), false);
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
    targets.push({ x, y, w, h, action, form, section });
    return inside(x, y, w, h);
  }
  function button(x, y, w, h, label, action, style = 'normal', size = 19) {
    const over = area(x, y, w, h, action) && !!action;
    const active = style === 'active',
      primary = style === 'primary' && action;
    const decorated = primary && w >= 250 && h >= 58;
    if (decorated) targets[targets.length - 1].decorated = true;
    if (decorated) screen.trim('action', x, y - 4, w, h + 8);
    else if (!action) box(x, y, w, h, '#0b1c21', '#263c40', 5);
    else screen.control(x, y, w, h, primary ? 'primary' : over ? 'hover' : style);
    text(
      x + w / 2,
      y + h / 2,
      label,
      size,
      !action ? dim : primary ? (over ? '#854019' : '#361e0d') : active || over ? gold : cream,
      'center',
      primary || active,
      decorated ? w * 0.66 : w - 14,
      decorated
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
    dirty = true;
  }
  function restart(source, difficulty, modeId) {
    return source?.custom
      ? desktop.restart(-1, '', JSON.stringify(source.custom))
      : desktop.restart(source, difficulty?.name || '', '', modeId || '');
  }
  function load(id, difficulty = run?.difficulty || normal, modeId = run?.modeId || basic.id) {
    if (!id?.custom) {
      if (!byId(modeId)) return;
      if (!progress.unlocked(modeId, id)) id = 0;
    }
    if (desktop.ready() && restart(id, difficulty, modeId)) return;
    run = new Run(id, event, difficulty, modeId);
    controls = new TowerControls(run, grow, () => tone(247), notify);
    forest.clear();
    home = false;
    targets = [];
    panel = '';
    pending = null;
    notice = '';
    clearHover();
    if (run.garden?.choices.length) show('garden');
  }
  function blur() {
    if (run?.phase === 'fight') {
      run.pause();
      dirty = true;
    }
  }
  function show(name) {
    blur();
    if (name === 'results') run.resultsShown = true;
    scrollBar = dragOffset = null;
    if (name === 'statistics') {
      previousPanel = panel;
      report = new Statistics.Report(run, controls.locked ? controls.tower?.serial : undefined);
      scrollRow = 0;
      revealRow(report.selected);
    }
    targets = [];
    panel = name;
    if (name !== 'confirm') pending = null;
    focus = -1;
    clearHover();
    if (name === 'custom') {
      setup = new Custom.Setup(run?.custom);
      setupTab = 0;
    }
    if (name === 'forecast') forecast = run.waveIndex;
    if (name === 'maps') selection = new Selection(progress, run);
  }
  function menu() {
    controls.select(-1);
    show('');
    home = true;
    menuIndex = 0;
  }
  function back(openMenu = false) {
    if (panel === 'confirm') home = false;
    if (panel) show(panel === 'statistics' ? previousPanel : '');
    else if (home && run) {
      home = false;
      targets = [];
    } else if (!home && run?.planner.mode) tool('');
    else if (!home && controls.tower) {
      controls.back();
      dirty = true;
    } else if (!home && openMenu) menu();
  }
  function startSelection() {
    if (selection.canStart) requestMap(selection.mapId, selection.difficulty, selection.modeId);
  }
  function requestMap(id, difficulty, modeId = run?.modeId || basic.id) {
    if (!run || run.fresh || run.phase === 'won' || run.phase === 'lost') load(id, difficulty, modeId);
    else {
      pending = { id, difficulty, modeId };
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
    dirty = true;
    tone(330);
  }
  function changeWave() {
    dirty = true;
    if (run.phase === 'plan') {
      notify(
        'Wave ' +
          run.waveIndex +
          ' cleared' +
          (run.paidLater ? '   ·   ' + run.paidLater + ' gold at wave end' : '')
      );
      tone(659);
      if (run.garden?.choices.length) show('garden');
      else if (run.garden?.lastPick) notify('New mutation   ·   ' + run.garden.lastPick.title);
    } else {
      controls.select(-1);
      if (run.phase === 'won') {
        progress.record(run);
        tone(784);
      } else show('results');
    }
  }
  function simulate(dt) {
    const fighting = run.phase === 'fight';
    const motion = run.advanceFrame(dt, speed);
    if (fighting && run.phase !== 'fight') changeWave();
    return motion;
  }
  function setSpeed(n) {
    speed = n;
    if (run.active) run.approaching = false;
  }
  function grow(id) {
    forest.effect('grow', { x: x(id), y: y(id) });
    tone(440 + run.plants.get(id).level * 66);
    dirty = true;
  }
  function tool(mode) {
    controls.select(-1);
    clearHover();
    notice = '';
    run.planner.open(mode);
  }
  function undo() {
    if (run.undo()) {
      dirty = true;
      controls.select(-1);
      forest.clear();
      tone(294);
    }
  }
  function mute() {
    sound = !sound;
    desktop.store('sound', sound ? 'on' : 'off');
    tone(490);
  }
  function panelKey(k) {
    const current = targets[focus];
    if (panel === 'garden' && ['1', '2', '3'].includes(k)) {
      const choice = run.garden.choices[Number(k) - 1];
      if (choice) pickMutation(choice.id);
      return;
    }
    if (panel === 'custom' && k === ' ') return requestMap(setup.build());
    if (k === 'tab' || k === 'backtab') {
      const sections = [...new Set(targets.filter((a) => a.action).map((a) => a.section))];
      const index = sections.indexOf(current?.section) + (k === 'tab' ? 1 : -1);
      const next = sections[(index + sections.length) % sections.length];
      focus = targets.findIndex((a) => a.action && a.section === next);
      if (next === 'campaignMode') focus += modes.indexOf(byId(selection.modeId));
      if (next === 'maps') focus += selection.mapId - selection.page.start;
      if (next === 'pages') focus += pages.indexOf(selection.page);
      if (next === 'difficulty') focus += difficulties.indexOf(selection.difficulty);
      if (next === 'waves') focus += forecast % 20;
      return;
    }
    if (k === 'enter') {
      if (['maps', 'difficulty'].includes(current?.section)) startSelection();
      else current?.action?.();
      return;
    }
    if (!current || !['left', 'right', 'up', 'down'].includes(k)) return;
    const delta = k === 'up' || k === 'left' ? -1 : 1;
    const vertical = k === 'up' || k === 'down';
    if (panel === 'statistics' && !report.map && current.section === 'towers') {
      const first = targets.findIndex((a) => a.section === 'towers');
      const index = Math.round(scrollRow) + focus - first;
      const next = Math.max(0, Math.min(report.rows.length - 1, index + delta));
      revealRow(report.rows[next]);
      focus = first + next - Math.round(scrollRow);
    } else if (panel === 'maps' && ['maps', 'difficulty'].includes(current.section)) {
      if (vertical) {
        selection.move(delta);
        focus = targets.findIndex((a) => a.section === 'maps') + selection.mapId - selection.page.start;
      } else {
        selection.changeDifficulty(delta);
        focus = targets.findIndex((a) => a.section === 'difficulty') + difficulties.indexOf(selection.difficulty);
      }
    } else if (current.section === 'waves') {
      forecast = Math.max(0, Math.min(run.map.waves.length - 1, forecast + delta * (vertical ? 10 : 1)));
      focus = targets.findIndex((a) => a.section === 'waves') + (forecast % 20);
    } else {
      const items = targets.filter((a) => a.action && a.section === current.section);
      const stride = vertical ? items.filter((a) => a.y === current.y).length : 1;
      const step = stride === items.length ? 1 : stride;
      focus = targets.indexOf(items[(items.indexOf(current) + delta * step + items.length) % items.length]);
    }
  }
  function key(k) {
    if (k === 'escape') return back(true);
    if (k === 'l' && (!panel || panel === 'settings')) return chooseLandscape(forest.nextLandscape());
    if (k === 't' && !home && run) {
      if (panel === 'statistics') return back();
      if (['', 'results', 'forecast', 'garden'].includes(panel)) return show('statistics');
    }
    if (!home && !panel && hover < 0 && ['e', 'r', 'u', 'x', 'd'].includes(k))
      pointer(mouseX, mouseY, false);
    if (!home && !panel && controls.key(k, hover)) {
      dirty = true;
      return;
    }
    if (k === 'f') desktop.fullscreen();
    if (k === 'm') mute();
    if (panel) return panelKey(k);
    if (k === '?') return show('help');
    if (home) {
      const items = menuItems();
      if (k === 'down' || k === 'tab') menuIndex = (menuIndex + 1) % items.length;
      if (k === 'up' || k === 'backtab') menuIndex = (menuIndex + items.length - 1) % items.length;
      if (k === 'enter') items[menuIndex][1]();
      return;
    }
    if (k === ' ') advance();
    const nextSpeed = speedForKey(speed, k);
    if (nextSpeed) setSpeed(nextSpeed);
    if (k === 'z') undo();
    if (k === 'w') show('forecast');
    if (k === 'a') run.toggleAutoStart();
    if (k === 'v' && run.garden) show('garden');
  }
  function pointer(px, py, click, held = false) {
    mouseX = px;
    mouseY = py;
    if (click || !held) dragOffset = null;
    if (scrollBar && (dragOffset !== null || inside(scrollBar.x - 6, scrollBar.top, 24, scrollBar.height))) {
      const { top, height, thumb, offset } = scrollBar;
      if (click) dragOffset = py >= offset && py < offset + thumb ? py - offset : thumb / 2;
      if (dragOffset !== null) {
        const fraction = (py - top - dragOffset) / (height - thumb);
        scroll(fraction * (report.rows.length - visibleRows) - scrollRow);
      }
      return true;
    }
    const hit = targets
      .slice()
      .reverse()
      .find((a) => inside(a.x, a.y, a.w, a.h));
    const at = hit || panel || home ? -1 : forest.pick(px, py - (height - 941) / 2, run.map);
    if (at !== hover) {
      hover = at;
      controls?.aim(at);
      dirty = true;
    }
    if (hit) {
      if (hit.form && controls.view === 'choices' && controls.preview !== hit.form) {
        controls.previewChoice(hit.form);
        dirty = true;
      }
      if (panel && click && hit.action) focus = targets.indexOf(hit);
      if (home && !panel) menuIndex = targets.indexOf(hit);
      if (click && hit.action) {
        hit.action();
        dirty = true;
      }
      return !!hit.action;
    }
    if (panel || home) return false;
    if (run.planner.mode) {
      if (run.planner.mode === 'draw' && (click || held)) {
        const error = run.planner.draw(at, click);
        if (error) notify(error);
        dirty = true;
      }
      return run.previews.has(at);
    }
    if (click) {
      const dismiss = controls.locked && controls.selected === at;
      controls.place(at, true);
      if (dismiss) clearHover();
      dirty = true;
    }
    return run.plants.has(at) || (!controls.tower && !!run.placement(at));
  }
  function planTools() {
    const p = run.planner,
      drawing = p.mode === 'draw';
    area(116, 10, 1440, 68, null);
    screen.trim('frieze', 36, 0, 1600, 88);
    button(125, 19, 170, 50, 'Blueprint  P', () => tool('draw'), drawing ? 'active' : 'normal');
    button(303, 19, 158, 50, 'Heatmap  H', () => tool('heat'), drawing ? 'normal' : 'active');
    if (drawing) {
      text(484, 31, p.cells.size + ' planned  ·  ' + p.cost + ' gold', 20, gold, 'left', true);
      text(484, 57, p.summary, 18, p.paths ? pale : red);
      button(
        976,
        19,
        150,
        50,
        'Clear',
        p.cells.size
          ? () => {
              p.clear();
              dirty = true;
            }
          : null
      );
      button(
        1146,
        19,
        254,
        50,
        'Build ' + p.count + ' · ' + p.count * towers[0].cost + ' gold',
        p.count
          ? () => {
              p.build();
              dirty = true;
              tone(440);
            }
          : null,
        'primary'
      );
    } else {
      button(495, 19, 65, 50, '←', () => p.cycle(-1));
      screen.sprite(towers[p.type].sprite, 603, 44, 56);
      text(635, 44, towers[p.type].name, 21, cream, 'left', true);
      button(787, 19, 65, 50, '→', () => p.cycle(1));
      text(887, 32, 'Low', 17, pale);
      ['#446778', '#48cdb6', '#86e6a3', '#ffdb69'].forEach((color, i) =>
        screen.rect(934 + 44 * i, 25, 41, 13, color)
      );
      text(1122, 32, 'High', 17, gold);
      text(
        887,
        56,
        p.cells.size ? 'Includes planned Buds  ·  Level 1' : 'Current layout  ·  Level 1',
        17,
        pale
      );
    }
    button(1410, 19, 136, 50, 'Done  Esc', () => tool(''), 'primary');
  }
  function hudButton(cx, cy, width, label, action, active = false, h = 54) {
    const over = area(cx - width / 2, cy - h / 2, width, h, action);
    if (active || over) screen.rect(cx - width / 2 + 5, cy + Math.min(19, h / 2 - 1), width - 10, 1.5, gold);
    text(cx, cy, label, 18, active || over ? gold : cream, 'center', active, width - 4);
  }
  function hud() {
    const planning = run.phase === 'plan',
      fighting = run.phase === 'fight';
    if (run.planner.mode) planTools();
    else if (planning && !controls.tower && run.garden?.recap.length && !run.plants.has(hover)) {
      button(76, 15, 174, 54, 'Blueprint  P', () => tool('draw'));
      button(1422, 15, 174, 54, 'Heatmap  H', () => tool('heat'));
      gardenRecap(260, 12, 1152);
    } else if (!controls.tower && (planning || run.active) && !run.plants.has(hover)) {
      // The centre stays open to the distant valley.
      screen.trim('hint', 6, 6, 644, 70);
      screen.sprite(0, 79, 41, 52);
      text(108, 41, 'Bud · ' + towers[0].cost + ' gold', 20, gold, 'left', true, 162, true);
      for (const [a, key, label] of [
        [290, 'E', 'Build / pin'],
        [415, 'R', 'Upgrade'],
        [538, '?', 'Help'],
      ]) {
        text(a, 41, key, 18, gold, 'center', true);
        text(a + 16, 41, label, 17);
      }
      if (planning) {
        screen.trim('wings', 1206, 5, 460, 72);
        hudButton(1367, 41, 140, 'Blueprint  P', () => tool('draw'));
        screen.rect(1443, 29, 1, 24, '#d6ae6e99');
        hudButton(1511, 41, 124, 'Heatmap  H', () => tool('heat'));
      }
    }
    const cy = height - 46;
    area(14, cy - 38, 1644, 76, null);
    screen.trim('frieze', 0, cy - 46, 1672, 92);
    for (const x of [190, 1146, 1245]) screen.rect(x, cy - 15, 1, 30, '#d6ae6e88');
    hudButton(137, cy, 106, 'Menu  Esc', menu);
    const overWave = area(193, cy - 28, run.garden ? 295 : 363, 56, () => show('forecast'));
    const wave = 'Wave ' + pad(run.waveIndex + 1) + ' / ' + run.map.waves.length;
    text(206, cy, wave, wave.length > 12 ? 21 : 24, overWave ? gold : cream, 'left', false, 172, true);
    text(388, cy, 'W', 16, gold, 'center', true);
    if (planning) {
      run.wave.roster.forEach((unit, i) => {
        const space = run.garden ? 89 : 151;
        const cx = 415 + i * Math.min(53, Math.floor(space / run.wave.roster.length));
        screen.sprite(unit.sprite, cx, cy - 9, 40);
        text(cx, cy + 15, unit.size, 15, cream, 'center', true);
      });
      if (run.history.length)
        hudButton(run.garden ? 566 : 598, cy - (run.garden ? 15 : 0), 84, 'Undo  Z', undo, false, run.garden ? 28 : 54);
    } else if (run.phase === 'pause') text(454, cy, 'PAUSED', 18, gold, 'center', true);
    else if (fighting) {
      const n = run.wave.wave.length;
      const progress = n ? run.spawned / n : 0;
      const span = run.garden ? 62 : 194;
      screen.rect(421, cy - 1.5, span, 3, '#c6a57950');
      screen.rect(421, cy - 1.5, progress * span, 3, gold);
      screen.sprite(15, 421 + progress * span, cy, 39);
    }
    if (run.garden) {
      const g = run.garden;
      const compact = planning && !!run.history.length;
      const y = compact ? cy + 14 : cy;
      const inspect = () => show('garden');
      if (g.choices.length || !g.picks.length)
        hudButton(566, y, 132, g.choices.length ? 'Pick  V' : 'Garden  V', inspect, true, compact ? 28 : 54);
      else {
        const start = 638 - 44 * g.picks.length;
        const h = compact ? 29 : 48;
        g.picks.forEach((card, i) => {
          const lit = run.active && g.lit(card);
          button(start + 44 * i, y - h / 2, 41, h, '', inspect, lit ? 'primary' : 'active');
          screen.sprite(card.icon, start + 44 * i + 21, y, Math.min(37, h));
        });
        if (g.picks.length < 3) button(500, y - h / 2, start - 504, h, 'V', inspect, 'normal', 16);
      }
    }
    screen.trim('treasury', 640, cy - 63, 392, 109);
    screen.sprite(13, 726, cy, 49);
    const danger = run.hp <= run.maxHp * 0.35;
    text(751, cy - 13, 'LIVES', 13, pale, 'left', true);
    text(
      751,
      cy + 10,
      run.healthLabel,
      run.healthLabel.length > 5 ? 18 : 23,
      danger ? red : cream,
      'left',
      true,
      94,
      true
    );
    screen.sprite(14, 869, cy, 43);
    text(895, cy - 13, 'GOLD', 13, pale, 'left', true);
    text(895, cy + 10, run.gold, run.gold > 9999 ? 18 : 23, gold, 'left', true, 76, true);
    hudButton(1090, cy, 104, 'Stats  T', () => show('statistics'));
    const overSpeed = area(1148, cy - 28, 95, 56, () => setSpeed(speed === 4 ? 1 : speed * 2));
    text(1196, cy - 8, speed + '×', 22, overSpeed ? cream : gold, 'center', true);
    const fast = fighting && run.elapsed && run.approaching && speed < 4;
    text(1196, cy + 13, fast ? 'Approach 4×' : 'Shift+,  Shift+.', 12, pale, 'center');
    hudButton(
      1305,
      cy,
      114,
      (run.autoStart ? 'Auto on' : 'Auto off') + '  A',
      () => run.toggleAutoStart(),
      run.autoStart
    );
    const overStart = area(1365, cy - 29, 224, 58, advance);
    screen.trim(fighting ? 'jade' : 'action', 1365, cy - 31, 224, 62);
    text(
      1477,
      cy - 8,
      run.waveAction,
      22,
      fighting ? (overStart ? gold : cream) : overStart ? '#95451c' : '#391e0e',
      'center',
      true,
      150,
      true
    );
    text(1477, cy + 13, 'Space', 14, fighting ? cream : '#55361b', 'center');
  }
  function choices(t) {
    const ids = controls.choices;
    const preview = controls.preview;
    area(66, 8, 1518, 142, null);
    box(66, 8, 1518, 142, '#081d24fc', '#d2ae6c', 6);
    towers.slice(1).forEach((k) => {
      const id = k.id;
      const a = 76 + ((id - 1) % 4) * 214;
      const w = id % 4 === 0 ? 230 : 208;
      const b = 15 + Math.floor((id - 1) / 4) * 44;
      if (!ids.includes(id)) {
        box(a, b, w, 40, '#0b1916', '#1d352f', 7);
        text(a + 18, b + 20, TowerControls.keys[id - 1].toUpperCase(), 16, edge, 'center');
        return;
      }
      const enabled = run.gold >= k.cost;
      area(a, b, w, 40, enabled ? () => controls.buy(id) : null, id);
      screen.control(a, b, w, 40, id === preview ? 'active' : 'normal');
      text(a + 16, b + 20, TowerControls.keys[id - 1].toUpperCase(), 17, gold, 'center', true);
      screen.sprite(k.sprite, a + 44, b + 20, 38);
      text(a + 61, b + 20, k.name, 15, enabled ? cream : dim, 'left', true, w - 125);
      text(a + w - 9, b + 20, k.cost + ' gold', 14, enabled ? gold : dim, 'right');
    });
    button(1464, 15, 110, 34, 'Back  Esc', () => controls.back(), 'normal', 16);
    caption(
      preview ? 1054 : 970,
      32,
      preview ? towers[preview].name : 'Choose a permanent tower type'
    );
    if (preview) {
      const info = towers[preview].info;
      screen.stamp(323, 1003, 79, 112, 112, false);
      screen.sprite(towers[preview].sprite, 1003, 79, 96);
      wrap(1054, 54, 511, info, 16, pale);
      const plant = Object.assign({ type: preview }, stats(preview));
      text(1054, 103, describe(plant).join(' · '), 15, cream, 'left', false, 520);
      text(1054, 130, run.planner.preview(t.id, plant).label, 17, gold, 'left', false, 511);
      text(1438, 32, controls.previewHint, 16, gold, 'right');
    } else {
      text(970, 79, 'Press a tower’s key to preview its range.', 20);
      text(970, 116, 'Press the same key again or Enter to confirm.', 18, pale);
    }
  }
  function inspector(t) {
    if (controls.view === 'choices') return choices(t);
    if (controls.view === 'branch') {
      const cost = run.price(t.id, t.type);
      area(28, 8, 1616, 136, null);
      box(28, 8, 1616, 136, '#081d24fc', '#d2ae6c', 6);
      caption(48, 37, towers[t.type].name + ' · Level 2');
      text(48, 67, cost + ' gold · Permanent', 18, pale);
      button(48, 91, 178, 39, 'Back', () => controls.back());
      branches[t.type].forEach(([name, info], i) => {
        const a = 261 + i * 687;
        const over = button(a, 18, 676, 114, '', cost <= run.gold ? () => controls.buy(t.type, i + 1) : null);
        text(a + 18, 41, (i ? 'B' : 'A') + '   ' + name, 22, over ? cream : gold, 'left', true);
        text(a + 18, 74, info, 18, cream, 'left', false, 635);
        text(a + 18, 106, describe(stats(t.type, 1, i + 1)).join(' · '), 16, pale, 'left', false, 640);
      });
      return;
    }
    const kind = towers[t.type];
    const sell = run.phase === 'plan' && run.selling;
    const cost = run.price(t.id, t.type);
    const next = t.type && isFinite(cost);
    const details = controls.view === 'details';
    screen.trim('frieze', 141, 2, 1390, 84);
    area(211, 9, 1250, 70, null);
    screen.sprite(kind.sprite, 251, 44, 64);
    caption(291, 30, t.type ? 'Level ' + (t.level + 1) + ' / 5' : 'Basic tower');
    title(291, 55, kind.name, 24);
    text(465, 30, controls.locked ? 'Pinned' : 'E  Pin', 15, pale, 'right');
    screen.rect(479, 23, 1.5, 42, edge);
    if (next) {
      caption(500, 30, !t.level ? 'Level 2 · Choose path' : upgradeLabel(t));
      text(500, 55, upgradeChange(t), 18, cream, 'left', true, 265);
    } else text(500, 44, t.type ? 'Fully upgraded' : 'This choice is permanent', 20, gold);
    if (!t.type || next)
      button(
        774,
        18,
        246,
        52,
        t.type ? 'Upgrade ' + cost + ' gold  R' : 'Choose type  R',
        !t.type || cost <= run.gold ? () => controls.key('r') : null,
        'primary',
        20
      );
    button(1030, 18, 120, 52, 'Details  D', () => controls.key('d'), details ? 'active' : 'normal', 18);
    if (sell)
      button(
        1210,
        18,
        175,
        52,
        'Sell +' + run.refund(t.id) + ' gold  X',
        () => controls.key('x'),
        'normal',
        15
      );
    button(1395, 18, 56, 52, 'Esc', () => controls.select(-1), 'normal', 17);
    if (!details) return;
    box(16, 85, 1640, 68, '#07130ff5', edge);
    const bonus = run.haste(t);
    const [branch, info] = branchInfo(t);
    caption(32, 99, branch);
    wrap(32, 111, 616, info, 16);
    function column(a, name, plant) {
      caption(a, 99, name);
      describe(plant).forEach((line, i) => text(a, 120 + i * 21, line, 17, i ? gold : cream));
    }
    column(670, bonus ? 'Current   ·   Attack speed ' + (bonus > 0 ? '+' : '') + percent(bonus) : 'Current', t);
    if (next) column(1165, upgradeLabel(t) + (!t.level ? ' · A' : ''), stats(t.type, t.level + 1, t.branch));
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
    const cx = 836;
    const items = menuItems();
    const width = run ? 572 : 726;
    const spacing = run ? 68 : 79;
    const top = (height - (width / 2 + 88 + items.length * spacing + 67)) / 2;
    const subtitle = run ? run.map.name + '   ·   ' + run.difficulty.name : 'T H E   L A S T   M O T H';
    const sub = top + width / 2 + 25;
    screen.trim('wordmark', cx - width / 2, top, width, width / 2);
    const pulse = Math.sin(time * 1.4);
    screen.stamp(323, cx, top + width * 0.15, 58 + 10 * pulse, 58 + 10 * pulse, false);
    for (const sign of [-1, 1]) {
      const spark = 24 + 8 * Math.sin(time * 1.8 + sign);
      screen.stamp(322, cx + sign * width * 0.183, top + width * 0.094, spark, spark, false);
      screen.rect(cx + sign * 242 - 57, sub, 114, 1, '#ffda8b80');
      screen.oval(cx + sign * 185, sub, 2.5, 2.5, gold);
    }
    text(cx, sub, subtitle, 20, gold, 'center', true, 356);
    items.forEach(([label, action], i) => {
      const y = sub + 63 + i * spacing;
      const focus = i === menuIndex;
      area(cx - 240, y, 480, spacing, action);
      if (focus) screen.trim('jade', cx - 249, y - 4, 498, spacing + 8);
      text(cx, y + spacing / 2, label, run ? 31 : 35, focus ? '#fff7ce' : cream, 'center', focus, 286, true);
    });
    screen.trim('flourish', cx - 127, sub + 68 + items.length * spacing, 254, 60);
  }
  function campaign(l, y) {
    const { mapId, modeId, difficulty, page, canStart } = selection;
    section = 'campaignMode';
    modes.forEach((mode, i) =>
      button(
        l + 322 + i * 230, y + 39, 219, 56, mode.name,
        () => selection.selectMode(mode.id), mode.id === modeId ? 'active' : 'normal'
      )
    );
    text(l, y + 139, selection.completed + ' / ' + maps.length + ' cleared', 21, gold, 'left', true);
    text(l + 1080, y + 139, selection.description, 20, pale, 'right', false, 880);
    section = 'pages';
    pages.forEach((group, i) =>
      button(l + 110 * i, y + 174, 100, 46, group.label,
        () => (selection.mapId = group.start), group === page ? 'active' : 'normal')
    );
    section = 'maps';
    for (let i = page.start; i < page.end; i++) {
      const map = maps[i], boss = map.boss;
      const b = y + 234 + 95 * (i - page.start);
      const active = i === mapId;
      const allowed = progress.unlocked(modeId, i);
      const over = area(l, b, 540, 84, () => (selection.mapId = i));
      screen.control(l, b, 540, 84, active ? 'active' : over ? 'hover' : 'normal');
      text(l + 18, b + 42, pad(i + 1), 20, allowed || active ? gold : dim);
      screen.sprite(boss.sprite, l + 89, b + 42, 72);
      text(l + 138, b + 29, map.name, 22, allowed || active ? cream : pale, 'left', true);
      text(l + 138, b + 58, boss.name + '   ·   Lv ' + boss.bossLevel, 17, pale);
      text(l + 518, b + 42, selection.status(i), 18, allowed ? gold : dim, 'right');
    }
    const right = l + 580;
    const map = maps[mapId];
    previewMap(screen, map, right, y + 174, forest.landscape);
    screen.outline(right, y + 174, 500, 260, edge, 1.5);
    const count = map.entrances.length;
    text(right, y + 471, map.name, 24, cream, 'left', true);
    const entrances = count + (count > 1 ? ' entrances' : ' entrance');
    text(right + 500, y + 471, entrances + '   ·   ' + map.forms + ' tower types', 18, pale, 'right');
    text(right, y + 513, map.boss.name + '   ·   Level ' + map.boss.bossLevel, 20, gold);
    text(right, y + 543, map.boss.phase, 17, pale, 'left', false, 500);
    caption(right, y + 598, 'Difficulty');
    text(right + 500, y + 598, difficulty.health + '% enemy health', 19, gold, 'right');
    section = 'difficulty';
    difficulties.forEach((d, i) =>
      button(right + 127 * i, y + 621, 119, 62, d.name, () => (selection.difficulty = d),
        d === difficulty ? 'active' : 'normal', 20)
    );
    section = 'start';
    button(right, y + 721, 500, 72, selection.startLabel,
      canStart ? startSelection : null, 'primary', canStart ? 25 : 20);
  }
  function custom(l, y, r) {
    const s = setup.settings;
    const right = r - 500;
    const width = right - l - 42;
    const tab = (value) => {
      setupTab = value;
    };
    button(r - 252, y + 28, 186, 48, 'Reset defaults', () => setup.preset());
    section = 'presets';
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
    section = 'tabs';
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
      const size = (width + 10) / 2;
      section = 'modes';
      Garden.modes.forEach((name, i) =>
        button(
          l + (i % 2) * size,
          y + 271 + Math.floor(i / 2) * 53,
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
      section = key;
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
      lines.forEach((line, i) => text(l, y + 578 + i * 34, line, 17, pale, 'left', false, width));
      if (s.ecosystem === 'On') Garden.Spirits.list.forEach((spirit, i) => {
        const at = l + (i + 0.5) * width / 4;
        screen.sprite(spirit.sprite, at, y + 699, 94);
        text(at, y + 763, spirit.title, 16, gold, 'center', true);
      });
    }
    if (advanced) {
      text(l, y + 618, 'Available towers', 19, pale, 'left', true);
      text(l + width, y + 618, 'Choose at least one type', 18, pale, 'right');
      const step = (width + 8) / 4;
      section = 'towers';
      towers.slice(1).forEach((tower, i) => {
        const a = l + (i % 4) * step,
          b = y + 643 + Math.floor(i / 4) * 58;
        const enabled = s.towers.includes(tower.id);
        const over = area(a, b, step - 8, 50, () => setup.toggle(tower.id));
        screen.control(a, b, step - 8, 50, enabled ? 'active' : over ? 'hover' : 'normal');
        screen.sprite(tower.sprite, a + 30, b + 25, 50);
        text(a + 61, b + 25, tower.name, 19, enabled ? gold : dim, 'left', enabled);
      });
    }
    caption(right, y + 225, 'Enemy paths');
    text(r, y + 225, s.entrances + (s.entrances === 1 ? ' entrance' : ' entrances'), 19, pale, 'right');
    previewMap(screen, setup.preview, right, y + 254, forest.landscape);
    screen.outline(right, y + 254, 500, 260, edge, 1.5);
    section = 'start';
    button(right, y + 527, 500, 52, 'Randomize map', () => setup.reroll());
    const [rules, start] = setup.summary;
    text(right + 250, y + 627, rules.join('   ·   '), 22, cream, 'center', true);
    text(right + 250, y + 665, start.join('   ·   '), 20, pale, 'center');
    text(right + 250, y + 704, 'Garden   ·   ' + Garden.name(s), 18, gold, 'center', true);
    button(right, y + 738, 500, 71, 'Start game', () => requestMap(setup.build()), 'primary', 25);
  }
  function pickMutation(id) {
    const g = run.garden;
    if (!g.choose(id)) return;
    show('');
    notify('New mutation   ·   ' + g.lastPick.title);
    tone(659);
  }

  function gardenRecap(l, y, w) {
    const rows = run.garden.recap;
    if (!rows.length) return;
    box(l, y, w, 62, '#0b211df7', edge, 10);
    const step = w / rows.length;
    rows.forEach(({ title, info }, i) => {
      const x = l + (i + 0.5) * step;
      text(x, y + 18, title, 17, gold, 'center', true, step - 10);
      text(x, y + 43, info, 16, cream, 'center', false, step - 10);
    });
  }

  function gardenPanel(l, y, r) {
    const g = run.garden;
    if (g.choices.length) {
      text(l, y + 140, g.hint, 21, pale);
      g.choices.forEach((card, i) => {
        const top = y + 175 + i * 120;
        const over = area(l, top, r - l, 108, () => pickMutation(card.id));
        box(l, top, r - l, 108, over ? moss : dark, over ? gold : edge);
        screen.sprite(card.icon, l + 49, top + 52, 74);
        text(l + 100, top + 24, i + 1 + '   ' + card.title, 23, cream, 'left', true);
        text(r - 25, top + 24, card.best, 18, gold, 'right', true);
        text(l + 100, top + 56, card.info, 19, cream, 'left', false, r - l - 125);
        text(l + 100, top + 85, g.context(card), 17, pale, 'left', false, r - l - 125);
      });
    } else {
      g.notes.forEach(({ title, info, sprite, tip }, i) => {
        const a = l + (i % 2) * 650, b = y + 136 + Math.floor(i / 2) * 136;
        if (sprite) screen.sprite(sprite, a + 37, b + 23, 78);
        const offset = sprite ? 88 : 0;
        text(a + offset, b, title, 20, gold, 'left', true);
        wrap(a + offset, b + 14, 622 - offset, info, 17, cream);
        if (tip) wrap(a + offset, b + 78, 622 - offset, tip, 16);
      });
    }
    if (!run.active) gardenRecap(l, y + (g.choices.length ? 542 : 148 + 136 * Math.ceil(g.notes.length / 2)), r - l);
  }
  function scroll(delta) {
    if (panel !== 'statistics' || report.map || report.rows.length <= visibleRows) return false;
    scrollRow = Math.max(0, Math.min(report.rows.length - visibleRows, scrollRow + delta));
    return true;
  }
  function revealRow(row) {
    const index = report.rows.indexOf(row);
    if (index < 0) return;
    scrollRow = Math.max(index - visibleRows + 1, Math.min(index, Math.round(scrollRow)));
  }
  function statisticsPanel(l, y, r) {
    const { metrics, labels, number, format, position } = Statistics;
    const s = report, t = s.selected;
    const go = (all, map, grouped) => () => {
      s.switchTo(all, map, grouped);
      scrollRow = 0;
      revealRow(s.selected);
    };
    const style = (active) => (active ? 'active' : 'normal');
    if (!s.book.wave) {
      title(l, y + 219, 'Waiting for the first wave');
      text(l, y + 270, 'Finish a wave to compare damage, kills and damage per gold.', 22, pale);
      button(l, y + 342, 210, 54, 'Back to game', back);
      return;
    }
    button(l + 354, y + 45, 136, 52, 'By tower', go(s.all, false, false), style(!s.map && !s.grouped));
    button(l + 498, y + 45, 126, 52, 'By type', go(s.all, false, true), style(!s.map && s.grouped));
    button(l + 632, y + 45, 158, 52, 'On the map', go(s.all, true), style(s.map));
    section = 'period';
    button(r - 493, y + 45, 237, 52, s.period, go(false, s.map), style(!s.all));
    button(r - 248, y + 45, 171, 52, 'All waves · ' + s.book.wave, go(true, s.map), style(s.all));

    scrollBar = null;
    const header = y + (s.map ? 132 : 200);
    if (!s.map) {
      section = 'highlights';
      s.highlights.forEach(({ label, value, row, idle }, i) => {
        const a = l + i * 285, b = y + 119;
        const over = area(a, b, 275, 68, () => {
          s.choose(row);
          revealRow(row);
        });
        box(a, b, 275, 68, over ? '#324638' : '#132c27', over ? gold : edge, 9);
        screen.sprite(towers[row.type].sprite, a + 29, b + 34, 47);
        text(a + 56, b + 14, label, 15, idle ? red : pale, 'left', false, 214);
        text(a + 56, b + 35, (idle ? 'Check ' : '') + towers[row.type].name, 18, cream, 'left', true, idle ? 175 : 120);
        text(a + 56, b + 55, s.highlightLocation(row), 15, pale);
        text(a + 261, b + 38, value, 18, idle ? red : gold, 'right', true, idle ? 28 : 91);
      });
      if (!s.highlights.length)
        text(l, y + 153, s.rows.length ? 'Select a row to compare individual placements.' : 'No towers in this period.', 20, pale);
    }
    section = 'metrics';
    const cols = [505, 617, 750];
    if (s.map) caption(l, header + 22, 'Wave ' + s.book.wave + ' layout   ·   Color by');
    else {
      caption(l + 12, header + 22, s.grouped ? 'Tower type' : 'Tower');
      text(l + 400, header + 22, 'Gold', 18, pale, 'center');
    }
    metrics.forEach((key, i) => {
      const current = s.metric === key;
      const arrow = !s.map && current ? (s.desc ? ' ↓' : ' ↑') : '';
      const width = [120, 87, 164][i];
      button(l + cols[i] - width / 2, header, width, 44, labels[i] + arrow, () => {
        s.order(key);
        scrollRow = 0;
      }, style(current), 17);
    });
    section = 'towers';
    const top = header + 52;
    if (s.map) {
      performanceMap(screen, run.map, s, l, top,
        (a, b, row) => area(a - 19, b - 18, 38, 36, () => s.choose(row)), forest.landscape);
      ['Zero', 'Low', 'Mid', 'High'].forEach((label, i) => {
        screen.rect(l + 93 * i, y + 699, 14, 14, ['#546975', '#48cdb6', '#92edaa', '#ffdb69'][i]);
        text(l + 93 * i + 21, y + 706, label, 17, pale);
      });
      text(l + 850, y + 706, 'Gold dots · reached     Shading · range', 18, gold, 'right');
    } else {
      const limit = Math.max(0, s.rows.length - visibleRows);
      scrollRow = Math.min(limit, scrollRow);
      const start = Math.round(scrollRow);
      s.rows.slice(start, start + visibleRows).forEach((row, i) => {
        const b = top + i * 60;
        const child = !row.members && row.type === s.expanded?.type;
        const over = area(l, b, 834, 56, () => {
          s.choose(row);
          if (row.members) {
            const index = s.rows.findIndex((item) => item.type === row.type);
            revealRow(s.rows[index + (s.open === row.type ? 1 : 0)]);
          }
        });
        box(l, b, 834, 56, t === row ? '#254a3e' : over ? '#324638' : child ? '#112923' : dark,
          over || row === t ? gold : edge, 7);
        const a = l + (child ? 12 : 0);
        screen.sprite(towers[row.type].sprite, a + 25, b + 27, row.type ? 44 : 33);
        const budGroup = !row.type && row.members;
        text(a + 51, b + (budGroup ? 28 : 17), s.heading(row, true), 16, row.type ? cream : pale, 'left', true, child ? 247 : 259);
        if (!budGroup) text(a + 51, b + 39, s.subtitle(row), 15,
          s.idle(row) ? red : pale, 'left', false, 243);
        if (!row.members) {
          const { left, top } = position(row);
          box(l + 314, b + 14, 45, 28, '#091917', edge, 3);
          screen.oval(l + 314 + left * 45, b + 14 + top * 28, 3.5, 3.5, gold);
        }
        text(l + 400, b + 28, number(row.spent), 17, pale, 'center');
        metrics.forEach((key, j) => {
          const active = s.metric === key && !budGroup;
          const cx = l + cols[j];
          text(cx, b + 26, format(row, key), 20, active ? gold : row.type ? cream : pale, 'center', active);
          if (active) {
            screen.rect(cx - 42, b + 44, 84, 4, '#304839');
            screen.rect(cx - 42, b + 44, 84 * s.barWidth(row), 4, gold);
          }
        });
      });
      if (limit) {
        const height = 60 * visibleRows - 4;
        const thumb = Math.max(32, height * visibleRows / s.rows.length);
        const offset = top + (height - thumb) * scrollRow / limit;
        scrollBar = { x: l + 842, top, height, thumb, offset };
        box(scrollBar.x, top, 10, height, dark, edge, 5);
        box(scrollBar.x, offset, 10, thumb, pale, pale, 5);
      }
    }

    const a = l + 876, width = r - a;
    box(a, y + 119, width, 615, '#102620', edge, 14);
    if (!s.map) {
      screen.save();
      screen.translate(a + (width - 425) / 2, y + 197);
      screen.scale(0.5);
      performanceMap(screen, run.map, s, 0, 0, null, forest.landscape);
      screen.restore();
    }
    if (t) {
      const total = s.total;
      screen.sprite(towers[t.type].sprite, a + 43, y + 157, 65);
      text(a + 82, y + 144, s.heading(t), 22, cream, 'left', true, width - 94);
      text(a + 82, y + 174, s.description(), 16, gold, 'left', false, width - 94);
      if (s.map) {
        metrics.forEach((key, i) => {
          text(a + 24, y + 240 + i * 51, labels[i], 20, pale);
          text(r - 24, y + 240 + i * 51, format(t, key), 22, gold, 'right', true);
        });
        caption(a + 24, y + 414, 'Contribution');
      } else text(a + 24, y + 453, s.contribution, 17, gold, 'left', true, width - 48);
      wrap(a + 24, y + 469, width - 48, s.context(t), 16, cream);
      wrap(a + 24, y + 510, width - 48, s.advice, 16);
      caption(a + 24, y + 577, 'Damage by wave');
      const peak = Math.max(1, ...total.history);
      const step = (width - 48) / s.book.wave;
      total.history.forEach((value, i) => {
        const wave = total.first + i;
        const h = Math.max(2, (40 * value) / peak);
        screen.rect(a + 24 + step * (wave - 1), y + 633 - h, Math.max(1, step - 2), h,
          wave === s.inspect ? gold : '#62c7ae');
      });
      section = 'history';
      button(a + 23, y + 641, 46, 36, '←', s.inspect > total.first ? () => s.inspect-- : null);
      text(a + width / 2, y + 659, s.historyLabel, 17, cream, 'center', false, width - 145);
      button(r - 69, y + 641, 46, 36, '→', s.inspect < total.last ? () => s.inspect++ : null);
      section = 'locate';
      const pin = !previousPanel && s.canPin(run);
      button(a + 23, y + 684, pin ? 210 : width - 46, 42, s.map ? 'Back to list' : 'Locate on map',
        go(s.all, !s.map));
      if (pin) button(r - 244, y + 684, 221, 42, 'Pin on board', () => {
        controls.select(t.id);
        back();
      }, 'primary');
    } else {
      title(a + 24, y + 158, 'Compare towers', 28);
      wrap(a + 24, y + (s.map ? 214 : 464), width - 48,
        s.map ? 'Choose a tower to see its range and damage history.'
          : 'Select a tower to see its range and damage history. Gold dots mark the tiles enemies reached.', 19);
    }
    text(l, y + 781, s.note, 19, pale);
    text(r, y + 781, 'T   Close', 18, gold, 'right');
  }
  function modal() {
    const w =
      panel === 'garden'
        ? 1380
        : panel === 'custom' || panel === 'statistics'
          ? 1440
          : panel === 'maps'
            ? 1152
            : panel === 'forecast'
              ? 1200
              : 790;
    const h = {
      garden: run?.garden?.choices.length ? (run.garden.recap.length ? 638 : 557)
        : 158 + 136 * Math.ceil((run?.garden?.notes.length || 0) / 2) + (run?.garden?.recap.length && !run.active ? 80 : 0),
      custom: 844,
      maps: 830,
      forecast: 720,
      statistics: 830,
      settings: 738,
      help: 732,
      confirm: 318,
      results: run?.garden ? 490 : 388,
    }[panel];
    const x = (1672 - w) / 2,
      y = (height - h) / 2,
      l = x + 36,
      r = x + w - 36;
    const won = run?.phase === 'won';
    const destination = pending?.id ?? 0;
    const same = destination === run?.source && (run?.custom || pending?.modeId === run?.modeId);
    targets = [];
    screen.rect(0, 0, 1672, height, '#000806bb');
    screen.panel(forest.landscape.id, x, y, w, h);
    const heading = {
      maps: 'Campaign',
      custom: 'Custom Game',
      garden: run?.garden?.heading,
      forecast: 'Wave forecast',
      statistics: 'Tower statistics',
      settings: 'Settings',
      help: 'Protect the base',
      confirm:
        same
          ? 'Restart this map?'
          : destination?.custom
            ? 'Start a custom game?'
            : 'Enter ' + maps[destination].name + '?',
      results: won
        ? run.hp === run.maxHp
          ? 'A perfect defense'
          : 'The base is safe'
        : 'You ran out of lives',
    }[panel];
    caption(
      l,
      y + 36,
      home || panel === 'maps' || panel === 'custom'
        ? 'The Last Moth'
        : run.map.name + '   ·   ' + run.difficulty.name
    );
    title(l, y + 82, heading, 41);
    section = 'close';
    button(r - 48, y + 28, 48, 48, '×', back, 'normal', 27);
    section = 'actions';
    if (panel === 'maps') campaign(l, y);
    else if (panel === 'custom') custom(l, y, r);
    else if (panel === 'garden') gardenPanel(l, y, r);
    else if (panel === 'statistics') statisticsPanel(l, y, r);
    else if (panel === 'forecast') {
      const first = Math.floor(forecast / 20) * 20;
      const total = run.map.waves.length;
      if (total > 20) {
        button(r - 390, y + 50, 124, 48, 'Previous', first ? () => (forecast = first - 20) : null);
        text(r - 197, y + 74, first + 1 + '–' + Math.min(total, first + 20), 19, pale, 'center');
        button(r - 130, y + 50, 74, 48, 'Next', first + 20 < total ? () => (forecast = first + 20) : null);
      }
      section = 'waves';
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
        const b = y + 318 + i * 109;
        screen.rect(l, b, w - 72, 1, edge);
        if (p.sprite >= 36) screen.sprite(p.sprite, l + 36, b + 51, 91);
        else {
          const row = p.sprite - 16;
          const pose = Math.floor(time * (Thornkeep.enemy.stride[row] ? 16 : 40)) % 16;
          screen.stamp(row * 16 + pose, l + 36, b + 51, 91, 91, false);
        }
        text(l + 87, b + 23, p.size + ' × ' + p.name, 20, cream, 'left', true);
        text(l + 310, b + 23, p.arrival, 17, pale);
        text(
          l + 87,
          b + 51,
          p.hp + ' health   ·   ' + p.speedLabel + ' tiles/s   ·   costs ' + lives(p.harm) + ' at the base',
          17,
          pale
        );
        if (p.phase) text(l + 87, b + 79, p.phase, 17, gold, 'left', false, 520);
        let right = r;
        for (const [id, n] of Object.entries(p.resist)) {
          if (!run.forms.includes(+id)) continue;
          text(right, b + 36, towers[id].name + ' −' + percent(n), 17, red, 'right');
          screen.sprite(towers[id].sprite, right - 148, b + 36, 48);
          right -= 185;
        }
      });
    } else if (panel === 'help') {
      const entries = [
        [
          'Lives and gold',
          'You lose lives when enemies reach the base. You get their gold when the wave ends. Kills earn gold right away. At zero lives, you lose.',
        ],
        [
          'Build towers',
          'Press E on an empty tile to build a Bud for 10 gold, or on a tower to pin it. You can build at any time. Leave a path to the base from every entrance.',
        ],
        [
          'Upgrade towers',
          'R or U upgrades the pinned or hovered tower. On a Bud, use 1234 / QWER / ASDF to preview a type. Repeat the key or press Enter to confirm.',
        ],
        [
          'Choose an upgrade path',
          'At level 2, choose A or B. The path is permanent. Levels 3 and 5 improve the tower’s ability. Press D for details or T for tower statistics.',
        ],
        [
          'Between waves',
          'P opens blueprints. H shows the heatmap. Use ← → to switch towers. Auto starts the next wave after 5s. ' +
            (run?.selling === 0
              ? 'You can’t sell towers in this game.'
              : 'Selling refunds ' + (run?.selling ?? 100) + '% of the total cost.'),
        ],
      ];
      entries.forEach(([name, desc], i) => {
        text(l, y + 142 + i * 100, name, 21, gold, 'left', true);
        wrap(l, y + 162 + i * 100, w - 72, desc);
      });
      text(l, y + 640, 'Shift+,  Slower     Shift+.  Faster     1, 2, 4  Set speed', 18, cream);
      text(l, y + 668, 'Space   Start / pause     A   Auto     Z   Undo     W   Waves     T   Stats', 18, cream);
      text(
        l,
        y + 696,
        'D  Details    X  Sell    V  Garden    F  Fullscreen    M  Sound    L  Landscape',
        18,
        cream
      );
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
      section = 'preferences';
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
      section = 'landscape';
      caption(l, y + 545, 'Landscape    ·    L to cycle');
      landscapes.forEach((item, i) => {
        const left = l + i * 244;
        const active = forest.landscape === item;
        const over = area(left, y + 566, 230, 136, () => chooseLandscape(item.id));
        screen.control(left, y + 566, 230, 136, active ? 'active' : over ? 'hover' : 'normal');
        screen.thumbnail(item.id, left + 5, y + 571);
        text(left + 115, y + 680, item.name, 20, active || over ? gold : cream, 'center', active);
      });
    } else if (panel === 'confirm') {
      text(l, y + 151, 'This ends the current run. Your best scores stay saved.', 21, pale);
      button(l, y + 216, 300, 62, 'Keep playing', back);
      button(
        r - 300,
        y + 216,
        300,
        62,
        same ? 'Restart' : 'Change map',
        () => load(destination, pending.difficulty, pending.modeId),
        'primary'
      );
    } else {
      title(
        l,
        y + 168,
        won
          ? lives(run.hp) + ' left'
          : 'Wave ' + (run.waveIndex + 1) + ' of ' + run.map.waves.length,
        42
      );
      let summary = 'Try a longer path or a different mix of towers.';
      if (won)
        summary = run.custom
          ? 'All ' + run.map.waves.length + ' waves cleared.'
          : (run.mapId + 1 === maps.length ? 'Campaign complete   ·   ' : '') +
            'Personal best   ·   ' + lives(progress.scores(run.modeId, run.difficulty)[run.mapId]);
      text(l, y + 234, summary, 21, pale);
      if (run.garden) run.garden.recap.forEach((row, i) =>
        text(l, y + 374 + 24 * i, row.title + '    ' + row.info, 17, gold));
      section = 'report';
      button(r - 165, y + 143, 165, 52, 'Statistics  T', () => show('statistics'));
      section = 'actions';

      if (run.custom) {
        button(
          l,
          y + 290,
          250,
          58,
          'New map',
          () => {
            show('custom');
            setup.reroll();
          },
          'primary'
        );
      } else if (won && run.mapId + 1 < maps.length) {
        button(l, y + 290, 250, 58, 'Next map', () => load(run.mapId + 1), 'primary');
      } else {
        button(l, y + 290, 250, 58, 'Play again', () => load(run.mapId), 'primary');
      }
      button(l + 266, y + 290, 220, 58, 'Back home', () => {
        run = null;
        menu();
      });
      button(r - 216, y + 290, 216, 58, 'Quit game', () => desktop.quit());
    }
    if (!targets[focus]?.action) {
      focus = targets.findIndex((a) => a.section !== 'close' && a.action);
      if (panel === 'maps')
        focus = targets.findIndex((a) => a.section === 'maps') + selection.mapId - selection.page.start;
      if (panel === 'custom') focus = targets.findIndex((a) => a.section === 'presets');
      if (panel === 'forecast') focus = targets.findIndex((a) => a.section === 'waves') + (forecast % 20);
      if (panel === 'results') focus = targets.findIndex((a) => a.section === 'actions');
      if (focus < 0) focus = 0;
    }
    const current = targets[focus];
    if (current.decorated) {
      for (const x of [current.x + 12, current.x + current.w - 12])
        screen.stamp(322, x, current.y + current.h / 2, 60, 60, false);
      screen.rect(current.x + current.w / 4, current.y + current.h - 13, current.w / 2, 2, dark);
    } else screen.outline(current.x + 4, current.y + 4, current.w - 8, current.h - 8, cream, 2);
    text(
      836,
      y + h + 24,
      'Tab   Sections       Arrows   Move       Enter   Confirm       Esc   Back',
      17,
      cream,
      'center'
    );
  }
  function tooltip() {
    let message = until > time ? notice : '';
    const planner = run.planner;
    const door = run.map.entrances.indexOf(hover);
    if (planner.mode === 'draw') {
      message =
        message || 'Drag or press E to draw or erase  ·  B builds in order  ·  Choose Done to build individual Buds';
    } else if (planner.mode === 'heat') {
      const info = planner.heatmap().entries.get(hover);
      message = !planner.paths
        ? planner.summary
        : info
          ? 'Estimate  ·  ' + info.label
          : 'Hover over a tile to preview the path and tower range  ·  Use the arrows to switch tower types';
    } else if (door >= 0)
      message =
        'Entrance ' + String.fromCharCode(65 + door) + '   ·   ' + (run.paths[door].length - 1) + ' steps';
    else if (hover === run.map.gate) message = 'Base   ·   ' + lives(run.hp) + ' left';
    else if (!controls.tower && (run.phase === 'plan' || run.active) && run.previews.has(hover)) {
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
    if (!planner.mode && t && !controls.tower) {
      const cost = run.price(t.id, t.type);
      const action = !t.type
        ? 'R   Choose type'
        : isFinite(cost)
          ? 'R   Upgrade ' + cost + ' gold'
          : 'Fully upgraded';
      message =
        towers[t.type].name +
        (t.type ? '   ·   Level ' + (t.level + 1) : '') +
        (t.branch ? ' · ' + branchInfo(t)[0] : '') +
        '     ' +
        describe(t).join(' · ') +
        '     E   Pin       ' +
        action;
    }
    if (message) {
      const w = Math.min(1300, message.length * 11 + 60);
      const cy = t && !controls.tower && !planner.mode ? 42 : 125;
      box((1672 - w) / 2, cy - 22, w, 44, '#07130ff5', edge);
      text(836, cy, message, 18, cream, 'center', false, w - 24);
    }
  }
  function frame(dt, h, focused = true) {
    time += dt;
    height = h;
    if (desktop.ready() && (!run || run.fresh) && panel !== 'custom' && restart(run?.source ?? -1, run?.difficulty, run?.modeId))
      return false;
    targets = [];
    if (home) {
      forest.ambience(time);
      screen.translate(0, -(height - 941) / 2);
      if (panel) modal();
      else titleScreen();
      return false;
    }
    let motion = 0;
    if (focused && !panel && run.advanceCountdown(dt)) advance();
    else motion = simulate(dt);
    const error = !controls.tower ? run.placement(hover)?.error : undefined;
    if (dirty || error !== hoverError || forest.needsPaint(run)) {
      hoverError = error;
      forest.paint(run, hover, controls.selected, controls.preview);
      dirty = false;
    }
    screen.overlay(board);
    forest.frame(run, time, motion, run.fraction, dt);
    if (!panel && run.phase === 'won' && !run.resultsShown && !forest.celebrating) show('results');
    screen.translate(0, -(height - 941) / 2);
    hud();
    if (controls.tower) inspector(controls.tower);
    if (controls.tower && !controls.view && run.phase === 'plan' && run.garden?.recap.length)
      gardenRecap(260, 85, 1152);
    if (panel) modal();
    else if (!controls.view && !(controls.tower && run.phase === 'plan' && run.garden?.recap.length)) tooltip();
    return run.phase === 'fight';
  }
  function check() {
    // Check later waves in Qt's JS engine too. The opening wave only has one pack.
    for (const map of maps)
      for (const { title, wave } of map.waves)
        if (wave.some((unit) => map.entrances[unit.door] === undefined))
          throw Error('Invalid spawn entrance in ' + map.name + ' · ' + title);
    const id = cell(10, 4);
    const [px, py] = forest.center(id);
    pointer(px, py + (height - 941) / 2, false);
    key('e');
    if (!run.plants.has(id) || run.gold !== 40) throw Error('Planting failed');
    key('r');
    key('1');
    key('enter');
    advance();
  }
  function checkPause() {
    if (run.phase !== 'pause' || !run.upgrade(controls.selected, 1)) throw Error('Pause or upgrade failed');
    advance();
    simulate(60);
    if (run.waveIndex !== 1 || run.hp !== 100 || run.gold !== 26) throw Error('Unexpected wave result');
    show('forecast');
  }
  return {
    atMenu: () => home,
    load: (id, name, modeId) => load(id, difficultyNamed(name), modeId || basic.id),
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
    scroll,
    back,
    pointer,
    blur,
    check,
    checkPause,
    updates: () => show('settings'),
  };
})();
