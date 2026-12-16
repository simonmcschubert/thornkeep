(() => {
  'use strict';
  if (Updates.launch()) return;
  const {
    Run,
    maps,
    towers,
    stats,
    describe,
    lives,
    upgradeLabel,
    upgradeChange,
    branches,
    branchInfo,
    x,
    y,
    difficulties,
    normal,
    difficultyNamed,
  } = Thornkeep;
  const $ = (id) => document.getElementById(id);
  const icon = (name) => '<svg aria-hidden="true"><use href="#' + name + '"/></svg>';
  const coin = (amount) => '<span class="price">' + icon('coin') + amount + '</span>';
  const token = (id) => {
    const { sheet, cols, rows, col, row } = spriteFrame(id);
    const position = (col * 100) / (cols - 1) + '% ' + (row * 100) / (rows - 1) + '%';
    return `<i aria-hidden="true" class="token ${sheet}" style="background-position:${position}"></i>`;
  };
  const pad = (n) => String(n).padStart(2, '0');
  const percent = (n) => Math.round(n * 100) + '%';
  const panel = $('panel'),
    card = $('inspector'),
    ground = $('ground');
  const sheets = {
    bosses: $('bosses'),
    spirits: $('spirits'),
    apparitions: $('apparitions'),
    habitats: $('habitats'),
    territories: $('territories'),
    mutations: $('mutations'),
    court: $('court-art'),
    botany: $('botany'),
    magic: $('magic'),
    motion: $('motion'),
    turns: $('turns'),
    ruins: $('ruins'),
  };
  const Forest = browserForest(ground, $('action'), sheets, $('nest'), $('air'));
  const { basic, modes, pages, Progress, Selection, byId } = CampaignModes;
  const saveKey = (id, difficulty) =>
    'thornkeep.records.v1' + (id === basic.id ? '' : '.' + id) + (difficulty === normal ? '' : '.' + difficulty.name);
  let saved = true;
  const progress = new Progress(
    (id, difficulty) => {
      try {
        return JSON.parse(localStorage.getItem(saveKey(id, difficulty)));
      } catch {
        saved = false;
      }
    },
    (id, difficulty, row) => {
      try {
        localStorage.setItem(saveKey(id, difficulty), JSON.stringify(row));
      } catch {
        saved = false;
      }
    }
  );
  const atMenu = () => !$('menu').hidden;
  let run,
    speed = 1,
    controls,
    hover = -1,
    hoverError,
    pointer,
    noticeTimer,
    sound = true,
    audio;
  let last = performance.now(),
    lastNote = 0;
  for (const name of ['botany', 'motion', 'mutations', 'spirits', 'bosses'])
    document.documentElement.style.setProperty('--' + name, 'url("' + sheets[name].src + '")');

  for (const name of ['frieze', 'wings', 'action', 'jade', 'corner', 'flourish', 'hint', 'treasury'])
    document.documentElement.style.setProperty('--' + name, 'url("' + $(name + '-art').src + '")');

  // A quiet set of plucked tones. Audio starts only after a gesture.
  function chime(hz, length = 0.24, gain = 0.042) {
    if (!sound || !window.AudioContext) return;
    audio ||= new AudioContext();
    const t = audio.currentTime;
    const oscillator = audio.createOscillator(),
      envelope = audio.createGain();
    oscillator.frequency.value = hz;
    envelope.gain.setValueAtTime(0.0001, t);
    envelope.gain.exponentialRampToValueAtTime(gain, t + 0.009);
    envelope.gain.exponentialRampToValueAtTime(0.0001, t + length);
    oscillator.connect(envelope).connect(audio.destination);
    oscillator.start();
    oscillator.stop(t + length + 0.02);
  }
  function event(kind, origin, end, value) {
    Forest.effect(kind, origin, end, value);
    if (kind === 'leak') chime(82, 0.65, 0.1);
    else if (kind === 'kill' && performance.now() - lastNote > 115) {
      lastNote = performance.now();
      chime([392, 494, 587, 740][run.gold % 4], 0.16, 0.018);
    }
  }
  function notify(message) {
    clearTimeout(noticeTimer);
    $('notice').textContent = message;
    $('notice').hidden = !message;
    if (message) noticeTimer = setTimeout(() => ($('notice').hidden = true), 2400);
  }
  function tooltip(text, e) {
    const tip = $('tooltip');
    if (!text) {
      tip.hidden = true;
      return;
    }
    tip.textContent = text;
    tip.hidden = false;
    const left = e.clientX + 18;
    tip.style.left =
      (left + tip.offsetWidth > innerWidth - 5 ? e.clientX - 18 - tip.offsetWidth : left) + 'px';
    tip.style.top = Math.min(innerHeight - 10 - tip.offsetHeight, Math.max(4, e.clientY + 18)) + 'px';
  }
  function stacks(w) {
    return w.roster
      .map((p) => '<span class="stack" title="' + p.name + '">' + token(p.sprite) + p.size + '</span>')
      .join('');
  }

  function paint() {
    if (run) Forest.paint(run, hover, controls.selected, controls.preview);
  }
  function wallet() {
    $('gold').textContent = run.gold;
    $('health').textContent = run.healthLabel;
    $('health').classList.toggle('compact', run.healthLabel.length > 5);
    $('gold').classList.toggle('compact', run.gold > 9999);
    $('health').parentNode.classList.toggle('danger', run.hp <= run.maxHp * 0.35);
    for (const b of card.querySelectorAll('[data-buy]')) {
      b.disabled = run.price(controls.selected, Number(b.dataset.buy)) > run.gold;
    }
    if (controls.view === 'choices') previewChoice();
    const sell = card.querySelector('[data-sell]');
    if (sell) sell.disabled = run.phase !== 'plan';
    const bonus = card.querySelector('[data-bonus]');
    if (bonus) {
      const haste = run.haste(controls.tower);
      bonus.innerHTML = haste ? '<br>Attack speed ' + (haste > 0 ? '+' : '') + percent(haste) : '';
    }
  }
  function waveTrack() {
    $('wave-track').style.setProperty('--sent', (100 * run.spawned) / run.wave.wave.length + '%');
  }
  function hud() {
    showSpeed();
    const planning = run.phase === 'plan',
      paused = run.phase === 'pause';
    $('planning').hidden = !planning;
    $('paused').hidden = !paused;
    $('wave-track').hidden = run.phase !== 'fight';
    if (run.phase === 'fight') waveTrack();
    $('hint').hidden = !!controls.tower || !(planning || run.active);
    const p = run.planner;
    const recap = planning && !p.mode && run.garden?.recap.length;
    $('recap').hidden = !recap;
    $('recap').innerHTML = recap ? recapRows() : '';
    $('pinned-recap').hidden = !(recap && controls.tower && !controls.view);
    $('pinned-recap').innerHTML = $('recap').innerHTML;
    $('build-hint').hidden = !!p.mode || !!recap;
    $('blueprint').hidden = $('heat').hidden = !planning;
    $('done').hidden = !p.mode;
    $('blueprint').setAttribute('aria-pressed', p.mode === 'draw');
    $('heat').setAttribute('aria-pressed', p.mode === 'heat');
    for (const id of ['draft', 'build-plan', 'clear-plan']) $(id).hidden = p.mode !== 'draw';
    for (const id of ['previous-form', 'heat-form', 'next-form', 'heat-key'])
      $(id).hidden = p.mode !== 'heat';
    if (p.mode === 'draw') {
      $('draft').textContent = p.cells.size + ' planned · ' + p.cost + ' gold · ' + p.summary;
      $('build-plan').textContent = 'Build ' + p.count + ' · ' + p.count * towers[0].cost + ' gold';
      $('build-plan').disabled = !p.count;
      $('clear-plan').disabled = !p.cells.size;
    } else if (p.mode === 'heat') {
      $('heat-form').textContent = towers[p.type].name + (p.cells.size ? ' · planned layout' : ' · Level 1');
    }
    $('wave').textContent = pad(run.waveIndex + 1);
    $('wave-total').textContent = ' / ' + run.map.waves.length;
    $('forecast').classList.toggle('compact', run.map.waves.length > 99);
    $('undo').hidden = !planning || !run.history.length;
    const g = run.garden;
    $('garden').hidden = !g;
    if (g) {
      $('garden').title = 'Garden · V · ' + g.picks.map((card) => card.title).join(', ');
      $('garden').innerHTML = (g.choices.length ? 'Pick mutation' :
        g.picks.map((card) => '<span title="' + card.title + '">' + token(card.icon) + '</span>').join('') || 'Garden') +
        '<kbd>V</kbd>';
    }
    if (planning) $('incoming').innerHTML = stacks(run.wave);
    $('auto').textContent = (run.autoStart ? 'Auto on' : 'Auto off') + '  A';
    $('auto').setAttribute('aria-pressed', run.autoStart);
    $('start').classList.toggle('fighting', run.phase === 'fight');
    $('start').innerHTML =
      icon(run.phase === 'fight' ? 'stop' : 'go') + '<strong>' + run.waveAction + '</strong><kbd>Space</kbd>';
    wallet();
  }
  function tool(mode) {
    clearHover();
    run.planner.open(mode);
    controls.select(-1);
    inspect();
    notify(
      mode === 'draw'
        ? 'Drag to draw or erase. Choose Done to build individual Buds.'
        : mode
          ? 'Hover over a tile to preview tower range. Use the arrows to switch tower types.'
          : ''
    );
  }
  function cycle(delta) {
    run.planner.cycle(delta);
    hud();
    paint();
    if (pointer && hover >= 0) ground.onpointermove(pointer);
  }
  $('blueprint').onclick = () => tool('draw');
  $('heat').onclick = () => tool('heat');
  $('done').onclick = () => tool('');
  $('previous-form').onclick = () => cycle(-1);
  $('next-form').onclick = () => cycle(1);
  $('build-plan').onclick = () => {
    run.planner.build();
    hud();
    paint();
  };
  $('clear-plan').onclick = () => {
    run.planner.clear();
    hud();
    paint();
  };
  function previewChoice() {
    const id = controls.preview;
    const preview = card.querySelector('.preview');
    for (const b of card.querySelectorAll('[data-form]'))
      b.classList.toggle('previewed', Number(b.dataset.form) === id);
    if (!id) {
      preview.innerHTML =
        '<strong>' +
        'Choose a permanent tower type' +
        '</strong><br>Press a tower’s key to preview its range. Press it again or Enter to confirm.';
    } else {
      const t = towers[id];
      preview.innerHTML =
        token(t.sprite) +
        '<strong>' +
        t.name +
        ' · ' +
        controls.previewHint +
        '</strong><br>' +
        (t.info +
            '<br>' +
            describe(stats(id)).join(' · ') +
            '<br>' +
            run.planner.preview(controls.selected, Object.assign({ type: id }, stats(id))).label);
    }
  }
  function choices(t) {
    const ids = controls.choices;
    const grid = towers
      .slice(1)
      .map((k) => {
        const key = '<kbd>' + TowerControls.keys[k.id - 1].toUpperCase() + '</kbd>';
        if (!ids.includes(k.id)) return '<span class="unavailable">' + key + '</span>';
        return `<button data-form="${k.id}" data-buy="${k.id}">${key}${token(k.sprite)}
        ${k.name}${coin(k.cost)}</button>`;
      })
      .join('');
    card.innerHTML =
      '<div class="picker"><div class="choices">' +
      grid +
      '</div><div class="preview" aria-live="polite"></div><button data-back>Back <kbd>Esc</kbd></button></div>';
    for (const b of card.querySelectorAll('[data-form]'))
      b.onpointerenter = b.onfocus = () => {
        controls.previewChoice(+b.dataset.form);
        previewChoice();
        paint();
      };
  }
  function branchChoices(t) {
    card.innerHTML =
      '<div class="branches"><strong>' +
      towers[t.type].name +
      ' · Level 2 · Permanent · ' +
      run.price(t.id, t.type) +
      ' gold</strong>' +
      branches[t.type]
        .map(
          ([name, info], i) =>
            `<button data-buy="${t.type}" data-key="${i ? 'b' : 'a'}"><span><strong>${i ? 'B' : 'A'} · ${name}</strong> · ${info}
        <em>${describe(stats(t.type, 1, i + 1)).join(' · ')}</em></span></button>`
        )
        .join('') +
      '<button data-back>Back</button></div>';
  }
  function inspect() {
    tooltip('');
    const t = controls.tower;
    card.hidden = !t;
    card.classList.toggle('picking', controls.picking);
    if (!t) card.innerHTML = '';
    else if (controls.view === 'branch') branchChoices(t);
    else if (controls.view === 'choices') {
      if (!card.querySelector('.picker')) choices(t);
    } else strip(t);
    hud();
    paint();
  }
  function strip(t) {
    const id = t.id;
    const kind = towers[t.type];
    const cost = run.price(id, t.type);
    const next = t.type && Number.isFinite(cost);
    const action = !t.type
      ? '<button class="primary buy" data-key="r">Choose type <kbd>R</kbd></button>'
      : next
        ? `<button class="primary buy" data-key="r" data-buy="${t.type}">Upgrade ${coin(cost)} <kbd>R</kbd></button>`
        : '';
    const heading = t.type ? 'Level ' + (t.level + 1) + ' / 5' : 'Basic tower';
    const change = next
      ? `<small>${t.level ? upgradeLabel(t) : 'Level 2 · Choose path'}</small>${upgradeChange(t)}`
      : t.type
        ? 'Fully upgraded'
        : 'This choice is permanent';
    const [branch, info] = branchInfo(t);
    const about = `<small>${branch}</small>${info}`;
    card.innerHTML = `
      <div class="strip">
        ${token(kind.sprite)}
        <strong><small>${heading}</small>${kind.name}</strong>
        <span class="pin">${controls.locked ? 'Pinned' : 'E Pin'}</span>
        <span class="change">${change}</span>
        ${action || '<span></span>'}
        <button data-key="d" aria-expanded="${controls.view === 'details'}">Details <kbd>D</kbd></button>
        <span></span>
        ${run.selling ? `<button class="sell" data-sell data-key="x">Sell +${coin(run.refund(id))} <kbd>X</kbd></button>` : '<span></span>'}
        <button class="close" aria-label="Close tower" title="Close tower (Esc or right-click)" data-close>Esc ${icon('close')}</button>
      </div>
      <div class="info" ${controls.view === 'details' ? '' : 'hidden'}>
        <div>${about}</div>
        <div><small>Current</small>${describe(t).join('<br>')}<span data-bonus></span></div>
        ${next ? `<div><small>${upgradeLabel(t)}</small>${describe(stats(t.type, t.level + 1, t.branch)).join('<br>')}</div>` : ''}
      </div>`;
  }
  function clearHover() {
    hover = -1;
    tooltip('');
    ground.style.cursor = 'default';
  }
  function grow(id) {
    Forest.effect('grow', { x: x(id), y: y(id) });
    chime(440 + run.plants.get(id).level * 66);
  }
  card.onclick = (e) => {
    const button = e.target.closest('button');
    if (!button || button.disabled) return;
    if (button.hasAttribute('data-close')) controls.select(-1);
    else if (button.hasAttribute('data-back')) controls.back();
    else if (button.dataset.form) controls.buy(+button.dataset.form);
    else controls.key(button.dataset.key, hover);
    inspect();
  };
  // A dialog can cover the board and close without another move over the canvas.
  document.addEventListener('pointermove', (e) => (pointer = e));
  document.addEventListener('pointerleave', () => (pointer = null));
  function drawPlan(id, first) {
    const error = run.planner.draw(id, first);
    if (error) notify(error);
    hud();
    paint();
  }
  ground.onpointerdown = (e) => {
    if (e.button === 0 && run.planner.mode === 'draw') {
      ground.setPointerCapture(e.pointerId);
      drawPlan(Forest.pick(e, run.map), true);
    }
  };
  ground.onpointermove = (e) => {
    const id = Forest.pick(e, run.map);
    const p = run.planner;
    if (p.mode) {
      ground.style.cursor = 'crosshair';
      if (p.mode === 'heat') {
        const info = p.heatmap().entries.get(id);
        tooltip(!p.paths ? p.summary : info ? 'Estimate · ' + info.label : '', e);
      }
      if (hover === id) return;
      hover = id;
      if (p.mode === 'draw' && e.buttons & 1 && ground.hasPointerCapture(e.pointerId)) drawPlan(id, false);
      else paint();
      return;
    }
    const previous = controls.selected;
    controls.aim(id);
    if (previous !== controls.selected) inspect();
    const t = run.plants.get(id),
      door = run.map.entrances.indexOf(id);
    const placement = !controls.tower ? run.placement(id) : null;
    let tip = '';
    if (t && !controls.tower) {
      const cost = run.price(id, t.type);
      const action = !t.type
        ? 'R · Choose type'
        : Number.isFinite(cost)
          ? 'R · Upgrade for ' + cost + ' gold'
          : 'Fully upgraded';
      tip =
        towers[t.type].name +
        (t.type ? ' · Level ' + (t.level + 1) : '') +
        (t.branch ? ' · ' + branchInfo(t)[0] : '') +
        '\n' +
        describe(t).join('\n') +
        '\n' +
        action;
    } else if (door !== -1)
      tip = 'Entrance ' + String.fromCharCode(65 + door) + ' · ' + (run.paths[door].length - 1) + ' steps';
    else if (id === run.map.gate) tip = 'Base · ' + lives(run.hp) + ' left';
    else if (placement) {
      if (!run.previews.get(id)) {
        const letters = run.blocked
          .get(id)
          .map((at) => String.fromCharCode(65 + run.map.entrances.indexOf(at)));
        tip =
          run.paths.length === 1
            ? 'Keep a path open to the base.'
            : 'Blocked entrance · ' + letters.join(', ');
      } else if (placement.error) tip = placement.error;
      else if (run.previews.get(id) !== run.paths) {
        tip = run.previews
          .get(id)
          .flatMap((route, i) => {
            const before = run.paths[i].length - 1,
              after = route.length - 1;
            if (before === after) return [];
            const entrance = run.paths.length === 1 ? 'Path' : String.fromCharCode(65 + i);
            return [entrance + ' · ' + before + ' → ' + after + ' steps'];
          })
          .join('\n');
      }
    }
    tooltip(tip, e);
    if (hover === id && hoverError === placement?.error) return;
    hover = id;
    hoverError = placement?.error;
    ground.style.cursor = t
      ? 'pointer'
      : placement
        ? placement.error
          ? 'not-allowed'
          : 'crosshair'
        : 'default';
    paint();
  };
  ground.onpointerleave = () => {
    clearHover();
    paint();
  };
  ground.onclick = (e) => {
    if (run.planner.mode) return;
    const id = Forest.pick(e, run.map);
    tooltip('');
    controls.place(id, true);
    hover = id;
    inspect();
  };
  ground.oncontextmenu = card.oncontextmenu = (e) => {
    e.preventDefault();
    if (run.planner.mode) return tool('');
    controls.select(-1);
    inspect();
  };
  $('undo').onclick = () => {
    if (run.undo()) {
      controls.select(-1);
      inspect();
      Forest.clear();
      chime(294);
    }
  };

  function showMenu(visible) {
    if (run?.phase === 'fight') advance();
    clearHover();
    if (controls?.tower) {
      controls.select(-1);
      inspect();
    }
    notify('');
    $('menu').hidden = !visible;
    $('return').hidden = $('again').hidden = !run;
    $('subtitle').textContent = run ? run.map.name + ' · ' + run.difficulty.name : 'The Last Moth';
    document.querySelector('main').classList.toggle('home', visible);
    if (visible) $(run ? 'return' : 'campaign').focus();
  }
  $('home').onclick = () => showMenu(true);
  $('return').onclick = () => showMenu(false);
  function load(id, difficulty = run?.difficulty || normal, modeId = run?.modeId || basic.id) {
    if (!id?.custom && (!byId(modeId) || !progress.unlocked(modeId, id))) return showMenu(true);
    if (Updates.applyPending(id?.custom ? null : id, difficulty.name, id?.custom, modeId)) return;
    if (panel.open) panel.close();
    run = new Run(id, event, difficulty, modeId);
    controls = new TowerControls(run, grow, () => chime(247), notify);
    showMenu(false);
    last = performance.now();
    Forest.clear();
    inspect();
    if (run.garden?.choices.length) garden();
  }
  function recapRows() {
    return run.garden.recap.map(({ title, info }) =>
      `<span><strong>${title}</strong>${info}</span>`).join('');
  }
  function garden() {
    const g = run.garden;
    const choosing = g.choices.length;
    const items = choosing ? g.choices : g.notes;
    modal(run.map.name, g.heading,
      (choosing ? '<p>' + g.hint + '</p>' : '') +
      items.map((item, i) => choosing
        ? `<button class="mutation" data-pick="${item.id}">${token(item.icon)}
            <span class="mutation-copy">
              <span class="mutation-heading"><strong>${i + 1} · ${item.title}</strong><b>${item.best}</b></span>
              ${item.info}<small>${g.context(item)}</small>
            </span></button>`
        : `<p class="garden-note">${item.sprite ? token(item.sprite) : ''}
            <span><strong>${item.title}</strong><br>${item.info}${item.tip ? '<small>' + item.tip + '</small>' : ''}</span></p>`).join('') +
      (!run.active && g.recap.length ? '<div class="recap">' + recapRows() + '</div>' : '')
    );
    for (const b of panel.querySelectorAll('[data-pick]'))
      b.onclick = () => {
        if (!g.choose(b.dataset.pick)) return;
        panel.close();
        hud();
        paint();
        notify('New mutation · ' + g.lastPick.title);
        chime(659);
      };
  }
  $('garden').onclick = garden;
  function advance() {
    if (run.garden?.choices.length) return garden();
    if (!run.active && run.phase !== 'plan') {
      results();
      return;
    }
    if (run.start()) {
      notify('');
      chime(330, 0.55);
      chime(494, 0.7, 0.021);
    } else run.pause();
    last = performance.now();
    hud();
    paint();
  }
  $('start').onclick = advance;
  $('auto').onclick = () => {
    run.toggleAutoStart();
    hud();
  };
  function setSpeed(n) {
    speed = n;
    if (run?.active) run.approaching = false;
    showSpeed();
  }
  function showSpeed() {
    const fast = run?.phase === 'fight' && run.approaching && speed < 4;
    $('rate').textContent = fast ? '4×' : speed + '×';
    $('speed').title = fast ? 'Approach at 4×, then ' + speed + '×' : 'Cycle speed (Shift+, slower · Shift+. faster)';
    $('speed').setAttribute('aria-label', fast ? $('speed').title : 'Cycle game speed, currently ' + speed + '×');
  }
  $('speed').onclick = () => setSpeed(speed === 4 ? 1 : speed * 2);
  setSpeed(speed);
  function soundLabel() {
    if ($('audio')) $('audio').textContent = sound ? 'Sound on' : 'Sound off';
  }
  const soundKey = 'thornkeep.sound';
  const landscapeKey = 'thornkeep.landscape';
  function chooseLandscape(id, save = true) {
    Forest.setLandscape(id);
    document.body.style.setProperty('--canopy', 'url("' + $(Forest.landscape.id).src + '")');
    for (const item of landscapes) $(item.id).hidden = item !== Forest.landscape;
    for (const button of panel.querySelectorAll('[data-landscape]'))
      button.setAttribute('aria-pressed', String(button.dataset.landscape === Forest.landscape.id));
    paint();
    if (save) {
      try {
        localStorage.setItem(landscapeKey, Forest.landscape.id);
      } catch {
        // Keep the landscape for this session when storage is disabled.
      }
    }
  }
  try {
    sound = localStorage.getItem(soundKey) !== 'off';
    chooseLandscape(localStorage.getItem(landscapeKey), false);
  } catch {
    // Both settings work without browser storage.
    chooseLandscape(Forest.landscape.id, false);
  }
  // Give the browser a chance to decode hidden paintings before a mid-wave switch.
  window.addEventListener('load', () => {
    for (const { id } of landscapes) {
      const image = $(id);
      if (image.hidden) image.decode().catch(() => {}); // The browser can retry when shown.
    }
  });
  function toggleSound() {
    sound = !sound;
    soundLabel();
    try {
      localStorage.setItem(soundKey, sound ? 'on' : 'off');
    } catch {
      // Keep the setting for this session.
    }
    chime(523);
  }
  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      notify('Use your browser’s fullscreen shortcut.');
    }
  }

  function modal(label, title, body, close = true) {
    if (run?.phase === 'fight') advance();
    clearHover();
    paint();
    panel.innerHTML =
      '<div class="row"><div><small>' +
      label +
      '</small><h2 id="heading">' +
      title +
      '</h2></div>' +
      (close ? '<button class="close" aria-label="Close" data-dismiss>' + icon('close') + '</button>' : '') +
      '</div>' +
      body;
    if (!panel.open) panel.showModal();
    panel.querySelector('button:not(.close):enabled, summary')?.focus();
    panel.scrollTop = 0;
  }
  function custom(randomize = false) {
    const setup = new Custom.Setup(run?.custom);
    if (randomize) setup.reroll();
    const presets = Object.keys(Custom.presets)
      .map((name) => `<button data-preset="${name}">${name}</button>`)
      .join('');
    const fields = (rows) =>
      rows
        .map(
          ([key, name, values]) =>
            `<label>${name}<select id="custom-${key}">${values
              .map((v) => `<option>${Custom.label(key, v)}</option>`)
              .join('')}</select></label>`
        )
        .join('');
    const choices = towers
      .slice(1)
      .map((t) => `<button data-tower="${t.id}">${token(t.sprite)}${t.name}</button>`)
      .join('');
    modal(
      'The Last Moth',
      'Custom Game',
      `
      <div class="presets">${presets}<button id="reset">Reset defaults</button></div>
      <div class="campaign custom">
        <div>
          <div class="row"><button id="basic">Basic</button><button id="advanced">Advanced</button><button id="garden-tab">Garden</button></div>
          <div id="basic-options">${fields(Custom.basic)}</div>
          <div id="advanced-options" hidden>${fields(Custom.advanced)}
            <p>Available towers · Choose at least one type</p>
            <div class="tower-options">${choices}</div>
          </div>
          <div id="garden-options" hidden>
            <div class="presets">${Garden.modes.map((name) => `<button data-mode="${name}">${name}</button>`).join('')}</div>
            ${fields(Garden.options)}
            <p id="garden-help"></p>
          </div>
        </div>
        <div class="setup">
          <small>Enemy paths</small>
          <canvas id="preview" width="500" height="260" aria-label="Enemy paths"></canvas>
          <button id="randomize">Randomize map</button>
          <div id="summary" aria-live="polite"></div>
          <em id="garden-summary"></em>
          <button id="begin" class="primary">Start game</button>
        </div>
      </div>`
    );
    function tab(name) {
      for (const key of ['basic', 'advanced', 'garden']) {
        $(key + '-options').hidden = key !== name;
        $(key === 'garden' ? 'garden-tab' : key).setAttribute('aria-pressed', String(key === name));
      }
    }
    const options = Custom.basic.concat(Custom.advanced, Garden.options);
    function refresh() {
      const s = setup.settings;
      for (const b of panel.querySelectorAll('[data-mode]'))
        b.setAttribute('aria-pressed', String(b.dataset.mode === Garden.name(s)));
      $('garden-summary').textContent = 'Garden · ' + Garden.name(s);
      $('garden-help').innerHTML =
        Garden.rules
          .filter(([key]) => s[key] !== 'Off')
          .map(([key]) => Garden.descriptions[key])
          .join('<br>') || 'Pick a garden mode or combine individual rules. Classic turns them all off.';
      if (s.ecosystem === 'On')
        $('garden-help').innerHTML += '<span class="visitors">' +
          Garden.Spirits.list.map((v) => '<span>' + token(v.sprite) + v.title + '</span>').join('') + '</span>';
      for (const [key, , values] of options) $('custom-' + key).selectedIndex = values.indexOf(s[key]);
      for (const b of panel.querySelectorAll('[data-tower]')) {
        const on = s.towers.includes(+b.dataset.tower);
        b.setAttribute('aria-pressed', String(on));
        b.disabled = on && s.towers.length === 1;
      }
      for (const b of panel.querySelectorAll('[data-preset]'))
        b.setAttribute('aria-pressed', String(b.dataset.preset === setup.presetName));
      const [rules, start] = setup.summary;
      $('summary').innerHTML = '<strong>' + rules.join(' · ') + '</strong><br>' + start.join(' · ');
      $('preview').map = setup.preview;
      Forest.preview($('preview'), setup.preview);
    }
    for (const [key, , values] of options) {
      $('custom-' + key).onchange = (e) => {
        setup.set(key, values[e.target.selectedIndex]);
        refresh();
      };
    }
    for (const b of panel.querySelectorAll('[data-tower]'))
      b.onclick = () => {
        setup.toggle(+b.dataset.tower);
        refresh();
      };
    for (const b of panel.querySelectorAll('[data-preset], #reset'))
      b.onclick = () => {
        setup.preset(b.dataset.preset);
        refresh();
      };
    for (const b of panel.querySelectorAll('[data-mode]'))
      b.onclick = () => {
        setup.mode(b.dataset.mode);
        refresh();
      };
    $('garden-tab').onclick = () => tab('garden');
    $('basic').onclick = () => tab('basic');
    $('advanced').onclick = () => tab('advanced');
    $('randomize').onclick = () => {
      setup.reroll();
      refresh();
    };
    $('begin').onclick = () => confirmMap(setup.build());
    tab('basic');
    refresh();
  }
  function campaign() {
    const selection = new Selection(progress, run);
    const tabs = modes.map((mode) => `<button data-campaign="${mode.id}">${mode.name}</button>`).join('');
    const ranges = pages.map((page) => `<button data-page="${page.start}">${page.label}</button>`).join('');
    const levels = difficulties.map((d) => `<button data-difficulty="${d.name}">${d.name}</button>`).join('');
    modal(
      'The Last Moth',
      'Campaign',
      `<div class="campaign">
        <div class="modes campaigns" role="group" aria-label="Campaign mode">${tabs}</div>
        <div class="row campaign-progress">
          <strong id="cleared"></strong><span class="end" id="mode-description"></span>
        </div>
        <div class="maps">
          <div class="modes pages" role="group" aria-label="Maps">${ranges}</div>
          <div id="map-list"></div>
        </div>
        <div class="setup">
          <canvas id="preview" width="500" height="260" aria-label="Enemy paths"></canvas>
          <div id="selection" aria-live="polite"></div>
          <div class="row"><small>Difficulty</small><span class="end" id="health-scale"></span></div>
          <div class="modes" role="group" aria-label="Difficulty">${levels}</div>
          <button id="begin" class="primary">Start map</button>
        </div>
      </div>` + (saved ? '' : '<p>Scores are available only in this session.</p>')
    );
    let shown;
    function select() {
      const { mapId, modeId, difficulty, page, canStart } = selection;
      if (shown !== page) {
        shown = page;
        $('map-list').innerHTML = maps.slice(page.start, page.end).map((m, n) =>
          `<button class="tile" data-map="${page.start + n}">
            <small>${pad(page.start + n + 1)}</small>${token(m.boss.sprite)}
            <span><b>${m.name}</b><em>${m.boss.name} · Lv ${m.boss.bossLevel}</em></span>
            <span></span>
          </button>`
        ).join('');
      }
      for (const tile of panel.querySelectorAll('[data-map]')) {
        const i = Number(tile.dataset.map);
        tile.setAttribute('aria-pressed', String(i === mapId));
        tile.classList.toggle('locked', !progress.unlocked(modeId, i));
        tile.lastElementChild.textContent = selection.status(i);
      }
      for (const b of panel.querySelectorAll('[data-campaign]'))
        b.setAttribute('aria-pressed', String(b.dataset.campaign === modeId));
      for (const b of panel.querySelectorAll('[data-page]'))
        b.setAttribute('aria-pressed', String(Number(b.dataset.page) === page.start));
      for (const b of panel.querySelectorAll('[data-difficulty]'))
        b.setAttribute('aria-pressed', String(b.dataset.difficulty === difficulty.name));
      const map = maps[mapId];
      const count = map.entrances.length;
      $('mode-description').textContent = selection.description;
      $('cleared').textContent = selection.completed + ' / ' + maps.length + ' cleared';
      $('health-scale').textContent = difficulty.health + '% enemy health';
      $('selection').innerHTML =
        `<div class="row"><b>${map.name}</b><em class="end">${count} entrance${count > 1 ? 's' : ''} · ${map.forms} tower types</em></div>
         <strong>${map.boss.name} · Level ${map.boss.bossLevel}</strong><em>${map.boss.phase}</em>`;
      $('preview').map = map;
      Forest.preview($('preview'), map);
      $('begin').disabled = !canStart;
      $('begin').textContent = selection.startLabel;
    }
    const chooser = panel.querySelector('.campaign');
    chooser.onclick = (e) => {
      const b = e.target.closest('button');
      if (!b || b.disabled) return;
      const { campaign, page, map, difficulty } = b.dataset;
      if (campaign) selection.selectMode(campaign);
      else if (page) selection.mapId = Number(page);
      else if (map) selection.mapId = Number(map);
      else if (difficulty) selection.difficulty = difficultyNamed(difficulty);
      else if (b === $('begin')) return confirmMap(selection.mapId, selection.difficulty, selection.modeId);
      select();
    };
    const selected = (attr) => chooser.querySelector('[' + attr + '][aria-pressed="true"]');
    chooser.onkeydown = (e) => {
      if (!e.target.matches('[data-map], [data-difficulty]')) return;
      if (e.key === 'Enter' && e.target.getAttribute('aria-pressed') === 'true') {
        e.preventDefault();
        if (!e.repeat) $('begin').click();
        return;
      }
      const step = { ArrowUp: -1, ArrowDown: 1, ArrowLeft: -1, ArrowRight: 1 }[e.key];
      if (!step) return;
      e.preventDefault();
      const vertical = e.key === 'ArrowUp' || e.key === 'ArrowDown';
      if (vertical) selection.move(step);
      else selection.changeDifficulty(step);
      select();
      selected(vertical ? 'data-map' : 'data-difficulty').focus();
    };
    select();
    selected('data-map').focus({ preventScroll: true });
  }
  $('campaign').onclick = campaign;
  $('custom').onclick = () => custom();
  function canRestart() {
    return !run || run.fresh || run.phase === 'won' || run.phase === 'lost';
  }
  function confirmMap(id, difficulty, modeId = run?.modeId || basic.id) {
    if (canRestart()) {
      load(id, difficulty, modeId);
      return;
    }
    const same = run.source === id && (run.custom || modeId === run.modeId);
    showMenu(false);
    modal(
      'Leave this run?',
      same
        ? 'Restart ' + run.map.name + '?'
        : id?.custom
          ? 'Start a custom game?'
          : 'Enter ' + maps[id].name + '?',
      '<p>This ends the current run. Your best scores stay saved.</p><div class="actions"><button data-dismiss>Keep playing</button>' +
        '<button class="primary" id="replace">' +
        (same ? 'Restart' : 'Change map') +
        '</button></div>'
    );
    $('replace').onclick = () => load(id, difficulty, modeId);
  }
  $('again').onclick = () => confirmMap(run.source, run.difficulty);
  $('preferences-menu').onclick = () => {
    Updates.settings(modal, canRestart, () => {
      const current = run?.phase === 'plan' ? run : null;
      Updates.applyPending(current?.mapId, current?.difficulty.name, current?.custom, current?.modeId);
    });
    $('audio').onclick = toggleSound;
    $('display').onclick = toggleFullscreen;
    for (const item of landscapes) {
      const button = document.createElement('button');
      button.dataset.landscape = item.id;
      button.setAttribute('aria-pressed', String(item === Forest.landscape));
      const image = new Image();
      image.alt = '';
      image.src = $(item.id).src;
      button.append(image, item.name);
      button.onclick = () => chooseLandscape(item.id);
      $('landscapes').append(button);
    }
    soundLabel();
  };
  $('guide').onclick = () =>
    modal(
      'Thornkeep',
      'Protect the base',
      '<p><strong>Lives and gold.</strong> You lose lives when enemies reach the base. You get their gold when the wave ends. Kills earn gold right away. At zero lives, you lose.</p>' +
        '<p><strong>Build towers.</strong> Enemies take the shortest path to the base. Hover over an empty tile to preview the path. Press E to build a Bud for 10 gold or pin an existing tower. You can build and upgrade even during a wave or while paused. Leave a path to the base for every enemy and entrance. Towers can shoot over other towers.</p>' +
        '<p><strong>Upgrade towers.</strong> R or U upgrades the pinned tower or the one under the cursor. For a Bud, preview a tower type with 1234 / QWER / ASDF. Press the same key again or Enter to confirm. At level 2, press A or B to choose a permanent upgrade path. Levels 3 and 5 improve the tower’s ability. Right-click or press Esc to close tower details.</p>' +
        '<p><strong>Between waves.</strong> P opens the blueprint. H shows the heatmap. Use the arrows to switch tower types. Undo changes until the wave starts. Auto starts the next wave after 5 seconds. ' +
        (run?.selling === 0
          ? 'You can’t sell towers in this game.'
          : 'Selling refunds ' + (run?.selling ?? 100) + '% of the tower and upgrade costs.') +
        '</p><p>Survive 20 waves in Campaign to unlock the next map. Custom games have separate rules.</p><hr>' +
        '<p>D Details · X Sell · V Garden · A Auto · T Statistics</p><p>Tab changes sections. Use the arrows and Enter to choose.</p>' +
        '<p><kbd>Shift+,</kbd> Slower &nbsp; <kbd>Shift+.</kbd> Faster &nbsp; <kbd>1</kbd> <kbd>2</kbd> <kbd>4</kbd> Set speed</p>' +
        '<p><kbd>Space</kbd> Start / pause &nbsp; <kbd>Z</kbd> Undo</p>' +
        '<p><kbd>W</kbd> Waves &nbsp; <kbd>M</kbd> Sound &nbsp; <kbd>L</kbd> Landscape &nbsp; <kbd>F</kbd> Fullscreen &nbsp; <kbd>Esc</kbd> Close</p>'
    );
  $('forecast').onclick = () => {
    const list = run.map.waves
      .map(({ roster, wave, title, budget }, i) => {
        const rows = roster
          .map((p) => {
            const resist = Object.entries(p.resist)
              .filter(([id]) => run.forms.includes(Number(id)))
              .map(
                ([id, f]) =>
                  '<span class="penalty">' +
                  token(towers[id].sprite) +
                  towers[id].name +
                  ' −' +
                  percent(f) +
                  '</span>'
              )
              .join('');
            return (
              '<div class="pack row">' +
              token(p.sprite) +
              '<div>' +
              p.size +
              ' × ' +
              p.name +
              ' · ' +
              p.arrival +
              '<em>' +
              p.hp +
              ' health · ' +
              p.speedLabel +
              ' tiles/s · costs ' +
              lives(p.harm) +
              ' at the base</em>' +
              (p.phase ? '<em>' + p.phase + '</em>' : '') +
              resist +
              '</div></div>'
            );
          })
          .join('');
        const counts = run.map.entrances.map(
          (_, door) => String.fromCharCode(65 + door) + ' × ' + wave.filter((o) => o.door === door).length
        );
        return (
          '<details ' +
          (i === run.waveIndex ? 'class="current" open' : '') +
          '><summary>' +
          pad(i + 1) +
          ' ' +
          stacks({ roster }) +
          '</summary>' +
          (title !== 'Wave ' + (i + 1) ? '<h3>' + title + '</h3>' : '') +
          rows +
          '<em>' +
          counts.join(' · ') +
          ' · ' +
          budget +
          ' gold</em></details>'
        );
      })
      .join('');
    modal(
      run.map.name,
      'Wave forecast',
      '<p>Each group shows its entrance and start time. Rotating groups alternate between entrances.</p>' +
        list
    );
    const current = panel.querySelector('.current');
    current.querySelector('summary').focus();
    if (run.waveIndex > 1) panel.scrollTop = current.offsetTop - 45;
  };
  function statistics() {
    const s = new Statistics.Report(run, controls.locked ? controls.tower?.serial : undefined);
    const { metrics, labels, number, format } = Statistics;
    const previous = !panel.open
      ? null
      : $('play-next')
        ? results
        : panel.querySelector('summary')
          ? $('forecast').onclick
          : garden;
    modal(run.map.name + ' · ' + run.difficulty.name, 'Tower statistics', '<section id="report"></section>');
    if (previous) panel.addEventListener('close', previous, { once: true });
    const body = $('report');
    if (!s.book.wave) {
      body.innerHTML = '<p>Finish the first wave to compare damage, kills and damage per gold.</p>';
      panel.querySelector('.close').focus();
      return;
    }
    const pressed = (on) => 'aria-pressed="' + on + '"';
    function draw(focus, reveal = false) {
      const offset = body.querySelector('.stat-scroll')?.scrollTop || 0;
      const t = s.selected, total = s.total;
      const headers = metrics.map((key, i) => {
        const active = s.metric === key;
        const arrow = !s.map && active ? (s.desc ? ' ↓' : ' ↑') : '';
        return `<button data-sort="${key}" ${pressed(active)}>${labels[i]}${arrow}</button>`;
      }).join('');
      const canvas = '<canvas width="850" height="476" aria-label="Tower positions and selected range"></canvas>';
      let content;
      if (s.map) {
        content = `<div class="row"><strong>Wave ${s.book.wave} layout</strong>${headers}</div>
          <div class="performance">${canvas}</div>
          <p><span>Zero</span> · <span>Low</span> · <span>Mid</span> · <span>High</span>
            &nbsp; Gold dots show tiles reached. Shading shows range.</p>`;
      } else {
        const highlights = s.highlights.map(({ label, value, row, idle }, i) => `
          <button id="highlight-${i}" class="${idle ? 'idle' : ''}">
            ${token(towers[row.type].sprite)}<span><small>${label}</small>
            <b>${idle ? 'Check ' : ''}${towers[row.type].name}</b><strong>${value}</strong><em>${s.highlightLocation(row)}</em></span>
          </button>`).join('');
        content = `<div class="row highlights">${highlights}</div>
          <div class="stat-line row"><strong>${s.grouped ? 'Tower type' : 'Tower'}</strong><span>Gold</span>${headers}</div>
          <div class="stat-scroll" role="group" aria-label="Tower rankings">`;
        for (const [i, row] of s.rows.entries()) {
          const child = !row.members && row.type === s.expanded?.type;
          const state = row.members ? 'aria-expanded="' + (s.open === row.type) + '"' : pressed(t === row);
          const budGroup = !row.type && row.members;
          const cells = metrics.map((key) => {
            const bar = key === s.metric && !budGroup
              ? `<i style="width:${100 * s.barWidth(row)}%"></i>` : '';
            return `<span>${format(row, key)}${bar}</span>`;
          }).join('');
          let marker = '';
          if (!row.members) {
            const { left, top } = Statistics.position(row);
            marker = `<span class="position" aria-label="Column ${x(row.id) + 1}, row ${y(row.id) + 1}">
              <i style="left:${left * 100}%;top:${top * 100}%"></i></span>`;
          }
          const idle = s.idle(row);
          const subtitle = budGroup ? '' : `<em class="${idle ? 'idle' : ''}">${s.subtitle(row)}</em>`;
          content += `<button class="stat-line ${child ? 'child' : ''} ${budGroup ? 'buds' : ''}" data-row="${i}" ${state}>
            <span>${token(towers[row.type].sprite)}<span><b>${s.heading(row, true)}</b>${subtitle}</span>${marker}</span>
            <span>${number(row.spent)}</span>${cells}</button>`;
        }
        if (!s.rows.length) content += '<p>No towers in this period.</p>';
        content += '</div>';
      }
      const inset = s.map ? '' : canvas;
      let detail = inset + '<p>Select a tower to see its range and damage history. Gold dots mark tiles enemies reached.</p>';
      if (t) {
        const peak = Math.max(1, ...total.history);
        const bars = total.history.map((v, i) =>
          `<i style="height:${(100 * v) / peak}%;grid-column:${total.first + i}" class="${total.first + i === s.inspect ? 'current' : ''}"></i>`
        ).join('');
        const stats = metrics.map((key, i) => `<div class="row">${labels[i]}<b class="end">${format(t, key)}</b></div>`).join('');
        detail = `<strong>${s.heading(t)}</strong><div class="location">${s.description()}</div>
          ${s.map ? stats : inset + '<p><strong>' + s.contribution + '</strong></p>'}
          <p>${s.context(t)}</p><p>${s.advice}</p>
          <small>Damage by wave</small><div class="history-bars" style="grid-template-columns:repeat(${s.book.wave},1fr)">
            ${bars}</div>
          <div class="row"><button id="earlier" aria-label="Earlier wave" ${s.inspect === total.first ? 'disabled' : ''}>←</button>
            ${s.historyLabel}<button id="later" aria-label="Later wave" ${s.inspect === total.last ? 'disabled' : ''}>→</button></div>
          <div class="row locate"><button id="locate">${s.map ? 'Back to list' : 'Locate on map'}</button>
          ${!previous && s.canPin(run) ? '<button id="pin-tower" class="primary">Pin on board</button>' : ''}</div>`;
      }
      body.innerHTML = `<div class="row">
        <button id="by-tower" ${pressed(!s.map && !s.grouped)}>By tower</button>
        <button id="by-type" ${pressed(!s.map && s.grouped)}>By type</button>
        <button id="on-map" ${pressed(s.map)}>On the map</button>
        <button id="last-wave" ${pressed(!s.all)}>${s.period}</button>
        <button id="all-waves" ${pressed(s.all)}>All waves · ${s.book.wave}</button>
        </div><div class="report-layout"><div>${content}</div><aside>${detail}</aside></div><p>${s.note}</p>`;
      const bind = (b, action, reveal = false) => {
        if (!b) return;
        b.onclick = () => {
          action();
          draw(b.id, reveal);
        };
      };
      bind($('by-tower'), () => s.switchTo(s.all, false, false), true);
      bind($('by-type'), () => s.switchTo(s.all, false, true), true);
      bind($('on-map'), () => s.switchTo(s.all, true));
      bind($('last-wave'), () => s.switchTo(false, s.map), true);
      bind($('all-waves'), () => s.switchTo(true, s.map), true);
      bind($('locate'), () => s.switchTo(s.all, !s.map), true);
      if ($('pin-tower')) $('pin-tower').onclick = () => {
        controls.select(t.id);
        panel.close();
        inspect();
      };
      bind($('earlier'), () => s.inspect--);
      bind($('later'), () => s.inspect++);
      s.highlights.forEach(({ row }, i) => bind($('highlight-' + i), () => s.choose(row), true));
      for (const b of body.querySelectorAll('[data-sort]')) {
        b.id = 'sort-' + b.dataset.sort;
        bind(b, () => s.order(b.dataset.sort));
      }
      for (const b of body.querySelectorAll('[data-row]')) {
        const row = s.rows[Number(b.dataset.row)];
        b.id = row.members ? 'group-' + row.type : 'tower-' + row.serial;
        bind(b, () => s.choose(row));
      }
      const map = body.querySelector('canvas');
      if (s.map) {
        Forest.performance(map, run.map, s, (a, b, row) => {
          const pin = document.createElement('button');
          pin.id = 'tower-' + row.serial;
          pin.title = s.heading(row) + ' · ' + Statistics.region(row) + ' · ' + format(row, s.metric) + ' ' + labels[metrics.indexOf(s.metric)];
          pin.setAttribute('aria-label', pin.title);
          pin.style.left = (100 * a) / map.width + '%';
          pin.style.top = (100 * b) / map.height + '%';
          map.parentNode.appendChild(pin);
          bind(pin, () => s.choose(row));
        });
      } else {
        Forest.performance(map, run.map, s);
        const list = body.querySelector('.stat-scroll');
        if (!reveal && !focus.startsWith('sort-')) list.scrollTop = offset;
        const group = $(focus);
        const row = reveal ? $('tower-' + s.serial) : group?.getAttribute('aria-expanded') === 'true' && group.nextElementSibling;
        if (row) {
          const top = reveal ? row.offsetTop : group.offsetTop;
          if (top < list.scrollTop) list.scrollTop = top;
          else if (row.offsetTop + row.offsetHeight > list.scrollTop + list.clientHeight)
            list.scrollTop = row.offsetTop + row.offsetHeight - list.clientHeight;
        }
      }
      const next = $(focus);
      (next && !next.disabled ? next : $('by-tower')).focus({ preventScroll: true });
    }
    draw('by-tower', true);
  }
  $('statistics').onclick = statistics;
  function results() {
    run.resultsShown = true;
    const won = run.phase === 'won';
    const next = won && !run.custom && run.mapId + 1 < maps.length;
    const action = run.custom ? 'New map' : next ? 'Next map' : 'Play again';
    let wave = 'Wave ' + (run.waveIndex + 1);
    let details = '';
    if (run.custom) {
      wave += ' of ' + run.map.waves.length;
    } else {
      const best = progress.scores(run.modeId, run.difficulty)[run.mapId];
      const message = next
        ? 'Next map · ' + maps[run.mapId + 1].name
        : won
          ? 'You cleared the final map.'
          : 'Try a longer path or a different mix of towers.';
      details = `<p>${message}<br>Personal best · ${best ? lives(best) : 'No wins yet'}</p>`;
      if (!saved) details += '<p>Scores are available only in this session.</p>';
    }
    if (run.garden) details += '<div class="recap">' + recapRows() + '</div>';
    modal(
      run.map.name + ' · ' + run.difficulty.name + ' · ' + wave,
      won ? (run.hp === run.maxHp ? 'A perfect defense' : 'The base is safe') : 'You ran out of lives',
      `<div class="record">${run.hp}</div>${run.hp === 1 ? 'Life' : 'Lives'} left
      ${details}
      <div class="actions">
        <button class="primary" id="play-next">${action}</button>
        <button id="back-home">Back home</button>
        <button id="quit-game">Quit game</button>
      </div>
      <button id="review-run">Statistics · T</button>
      <p id="quit-help" role="status" hidden>Close this tab to quit Thornkeep.</p>`,
      !!run.custom
    );
    $('review-run').onclick = statistics;
    $('play-next').onclick = () => {
      if (run.custom) custom(true);
      else load(next ? run.mapId + 1 : run.mapId);
    };
    $('back-home').onclick = () => {
      panel.close();
      controls.select(-1);
      inspect();
      run = null;
      showMenu(true);
    };
    $('quit-game').onclick = () => {
      if (window.frameElement?.id === 'installed-thornkeep') window.parent.close();
      else window.close();
      $('quit-help').hidden = false;
    };
  }
  panel.onclick = (e) => {
    if (e.target.closest('[data-dismiss]')) panel.close();
  };
  function navigatePanel(e, key) {
    if (['1', '2', '3'].includes(key)) panel.querySelectorAll('[data-pick]')[Number(key) - 1]?.click();
    if (key === ' ' && panel.querySelector('.custom')) {
      e.preventDefault();
      $('begin').click();
      return;
    }
    if (key !== 'tab' && !key.startsWith('arrow')) return;
    const items = [...panel.querySelectorAll('button:enabled, select, summary')].filter(
      (b) => b.getClientRects().length
    );
    const group = (b) =>
      b.closest(
        '.presets, .row, .maps, .modes, .actions, .channels, #landscapes, .tower-options, .stat-scroll, .performance, label'
      ) || (b.matches('summary, [data-pick]') ? panel : b);
    const sections = [...new Set(items.map(group))];
    const current = group(e.target);
    if (key === 'tab') {
      e.preventDefault();
      const index = sections.indexOf(current) + (e.shiftKey ? -1 : 1);
      const next = sections[(index + sections.length) % sections.length];
      const buttons = items.filter((b) => group(b) === next);
      (buttons.find((b) => b.getAttribute('aria-pressed') === 'true') || buttons[0]).focus();
    } else if (!e.target.matches('select')) {
      const buttons = items.filter((b) => group(b) === current);
      if (buttons.length < 2) return;
      e.preventDefault();
      const delta = key === 'arrowup' || key === 'arrowleft' ? -1 : 1;
      const row = buttons.filter((b) => b.offsetTop === e.target.offsetTop);
      const stride = ['arrowup', 'arrowdown'].includes(key) && row.length < buttons.length ? row.length : 1;
      buttons[(buttons.indexOf(e.target) + delta * stride + buttons.length) % buttons.length].focus();
    }
  }
  document.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
    let key = e.key.toLowerCase();
    if (e.shiftKey && e.code === 'Period') key = 'faster';
    if (e.shiftKey && e.code === 'Comma') key = 'slower';
    if (e.repeat && !key.startsWith('arrow')) {
      e.preventDefault();
      return;
    }
    if (key === 't' && !atMenu() && run) {
      if (panel.open && $('report')) return panel.close();
      if (!panel.open || $('review-run') || panel.querySelector('[data-pick], details.current'))
        return statistics();
    }
    if (key === 'l' && (!panel.open || $('landscapes'))) return chooseLandscape(Forest.nextLandscape());
    if (panel.open) return navigatePanel(e, key);
    if (key === 'enter' && e.target.matches('[data-back]')) return;
    if (
      !atMenu() &&
      hover < 0 &&
      pointer &&
      document.elementFromPoint(pointer.clientX, pointer.clientY) === ground
    )
      ground.onpointermove(pointer);
    if (!atMenu() && controls.key(key.replace(/^arrow/, ''), hover)) {
      e.preventDefault();
      inspect();
      if (run.planner.mode === 'heat' && pointer && hover >= 0) ground.onpointermove(pointer);
      return;
    }
    if (key === 'm') return toggleSound();
    if (key === 'f') return toggleFullscreen();
    if (key === '?') return $('guide').click();
    if (atMenu()) {
      if (key === 'escape' && run) showMenu(false);
      if (key === 'arrowup' || key === 'arrowdown') {
        const items = [...$('menu').querySelectorAll('button:not([hidden])')];
        const next = items.indexOf(document.activeElement) + (key === 'arrowup' ? -1 : 1);
        items[(next + items.length) % items.length].focus();
      }
      return;
    }
    const nextSpeed = speedForKey(speed, key);
    if (nextSpeed) {
      e.preventDefault();
      setSpeed(nextSpeed);
    } else if (key === ' ') {
      e.preventDefault();
      advance();
    } else if (key === 'escape') {
      if (run.planner.mode) tool('');
      else if (!controls.tower) showMenu(true);
      else {
        controls.back();
        inspect();
      }
    } else if (key === 'a') $('auto').click();
    else if (key === 'v' && run.garden) garden();
    else if (key === 'z') $('undo').click();
    else if (key === 'w') $('forecast').click();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && run?.phase === 'fight') advance();
    last = performance.now();
  });

  function endWave() {
    if (run.phase !== 'plan') controls.select(-1);
    inspect();
    if (run.phase === 'plan') {
      notify(
        'Wave ' + run.waveIndex + ' cleared' + (run.paidLater ? ' · ' + run.paidLater + ' gold at wave end' : '')
      );
      chime(659, 0.45);
      if (run.garden?.choices.length) garden();
      else if (run.garden?.lastPick) notify('New mutation · ' + run.garden.lastPick.title);
      return;
    }
    if (run.phase === 'won' && !run.custom) {
      progress.record(run);
      chime(523, 0.9);
      chime(784, 1, 0.025);
    }
    if (run.phase === 'lost') results();
  }
  function frame(now) {
    const dt = Math.max(0, Math.min((now - last) / 1000, 0.2));
    last = now;
    requestAnimationFrame(frame);
    if (atMenu()) return Forest.ambience(now / 1000);
    let animationTime = run.phase === 'pause' ? 0 : dt;
    if (run.phase === 'fight') {
      const gold = run.gold,
        sent = run.spawned,
        approaching = run.approaching,
        haste = controls.tower && run.haste(controls.tower),
        hp = run.hp;
      animationTime = run.advanceFrame(dt, speed);
      if (run.phase !== 'fight') endWave();
      else {
        if (approaching !== run.approaching) showSpeed();
        if (gold !== run.gold || hp !== run.hp || (controls.tower && haste !== run.haste(controls.tower))) wallet();
        if (sent !== run.spawned) waveTrack();
        if (hover >= 0 && pointer && !controls.tower && run.placement(hover)?.error !== hoverError)
          ground.onpointermove(pointer);
      }
    } else if (!panel.open && !document.hidden && document.hasFocus() && run.countdown) {
      const before = run.countdown;
      if (run.advanceCountdown(dt)) advance();
      else if (run.countdown !== before) $('start').querySelector('strong').textContent = run.waveAction;
    }
    if (run.active && run.garden) {
      const icons = $('garden').querySelectorAll('span');
      run.garden.picks.forEach((card, i) => icons[i]?.classList.toggle('lit', run.garden.lit(card)));
    }
    if (Forest.needsPaint(run)) paint();
    Forest.frame(run, now / 1000, animationTime, run.fraction, dt);
    if (!panel.open && run.phase === 'won' && !run.resultsShown && !Forest.celebrating) results();
  }
  for (const image of [...Object.values(sheets), $('nest'), ...landscapes.map(({ id }) => $(id))])
    image.addEventListener('load', () => {
      Forest.invalidateTrail();
      paint();
      if ($('preview')) Forest.preview($('preview'), $('preview').map);
    });
  const initial = Updates.initialRun();
  const restored = Custom.restore(initial?.custom);
  if (restored) load(restored);
  else if (Number.isInteger(initial?.mapId))
    load(initial.mapId, difficultyNamed(initial.difficulty), initial.modeId);
  else showMenu(true);
  requestAnimationFrame(frame);
  document.documentElement.dataset.ready = 'yes';
})();
