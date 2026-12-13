(() => {
  'use strict';
  if (Updates.launch()) return;
  const { Run, maps, towers, stats, step, x, y, gate, difficulties, normal, difficultyNamed } = Thornkeep;
  const $ = (id) => document.getElementById(id);
  const icon = (name) => '<svg aria-hidden="true"><use href="#' + name + '"/></svg>';
  const coin = (amount) => '<span class="price">' + icon('coin') + amount + '</span>';
  const token = (i) =>
    '<i aria-hidden="true" class="token" style="background-position:' +
    ((i % 4) * 100) / 3 +
    '% ' +
    (Math.floor(i / 4) * 100) / 3 +
    '%"></i>';
  const pad = (n) => String(n).padStart(2, '0');
  const percent = (n) => Math.round(n * 100) + '%';
  const number = (n) => Number(n.toFixed(2));
  const panel = $('panel'),
    card = $('inspector'),
    ground = $('ground');
  const Forest = browserForest(ground, $('action'), $('grove'));
  const saveKey = (mode) => 'thornkeep.records.v1' + (mode === normal ? '' : '.' + mode.name);
  const scores = new Map();
  let saved = true;
  for (const mode of difficulties) {
    let found;
    try {
      found = JSON.parse(localStorage.getItem(saveKey(mode)));
    } catch {
      saved = false;
    }
    scores.set(
      mode,
      maps.map((_, i) =>
        Array.isArray(found) && Number.isInteger(found[i]) && found[i] > 0 && found[i] <= 100 ? found[i] : 0
      )
    );
  }
  const unlocked = (i) => i === 0 || difficulties.some((mode) => scores.get(mode)[i - 1] > 0);
  const atMenu = () => !$('menu').hidden;
  let run,
    speed = 1,
    selected = -1,
    hover = -1,
    noticeTimer,
    accumulator = 0,
    sound = true,
    audio;
  let last = performance.now(),
    lastNote = 0;
  document.documentElement.style.setProperty('--icons', 'url("' + $('grove').src + '")');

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
  function describe(t) {
    if (t.haste) return '+' + percent(t.haste) + ' fire rate · edge neighbors';
    const bits = [t.damage + ' damage', number(t.rate) + '/s', number(t.range) + ' reach'];
    if (t.slow) bits.push(percent(t.slow) + ' slow');
    if (t.burst) bits.push(t.burst + ' burst');
    if (t.dot) bits.push(t.dot + '/s for ' + t.duration + 's');
    if (t.max) bits.push('up to ' + t.damage * t.max + ' damage');
    return bits.join(' · ');
  }
  function stacks(w) {
    return w.roster
      .map((p) => '<span class="stack" title="' + p.name + '">' + token(p.sprite) + p.size + '</span>')
      .join('');
  }

  function paint() {
    if (run) Forest.paint(run, hover, selected);
  }
  function wallet() {
    $('gold').textContent = run.gold;
    $('health').textContent = run.hp;
    $('health').parentNode.classList.toggle('danger', run.hp <= 35);
    for (const b of card.querySelectorAll('[data-buy]')) {
      b.disabled = run.price(selected, Number(b.dataset.buy)) > run.gold;
    }
  }
  function hud() {
    const planning = run.phase === 'plan',
      paused = run.phase === 'pause';
    $('map-name').textContent = run.mapId + 1 + ' · ' + run.map.name;
    $('mode').textContent = run.difficulty.name;
    $('phase').textContent = {
      plan: 'Planning',
      fight: 'In flight',
      pause: 'Paused',
      lost: 'Fallen',
      won: 'Safe',
    }[run.phase];
    $('wave').textContent = pad(run.waveIndex + 1);
    $('incoming').innerHTML = stacks(run.wave);
    $('undo').disabled = !planning || !run.history.length;
    $('start').innerHTML =
      icon(run.phase === 'fight' ? 'stop' : 'go') +
      '<strong>' +
      (planning ? 'Start wave' : paused ? 'Resume' : run.active ? 'Pause' : 'Results') +
      '</strong>';
    $('hint').innerHTML = planning
      ? token(0) +
        '<span><strong>Plant a bud</strong> ' +
        coin(towers[0].cost) +
        '<br>' +
        (run.plants.size ? 'Click a tower to improve' : 'Click a square to grow') +
        '</span>'
      : '<span><strong>' +
        (paused ? 'Paused' : 'Lanes fixed') +
        '</strong><br>Click a tower to upgrade</span>';
    wallet();
  }
  function inspect(id) {
    selected = id;
    const t = run.plants.get(id);
    card.hidden = !t;
    if (!t) {
      card.innerHTML = '';
      paint();
      return;
    }
    card.className = t.x < 9 ? 'right' : 'left';
    const kind = towers[t.type],
      bonus = run.haste(t);
    const heading =
      '<div class="row">' +
      token(t.type) +
      '<div><small>' +
      (t.type ? 'Level ' + (t.level + 1) + ' / 5' : 'Basic tower') +
      '</small><h2>' +
      kind.name +
      '</h2></div>' +
      '<button class="close" aria-label="Close tower" data-close>' +
      icon('close') +
      '</button></div>';
    const info =
      '<div class="info">' +
      describe(t) +
      (bonus && !t.haste ? ' · Beacon +' + percent(bonus) : '') +
      '</div>';
    const sell =
      run.phase === 'plan'
        ? '<button class="sell" data-sell>' +
          (t.committed ? 'Sell tower' : 'Uproot for full refund') +
          coin(run.refund(id)) +
          '</button>'
        : '';
    let body;
    if (t.type === 0) {
      body =
        '<p>Choose one permanent form.</p><div class="choices">' +
        towers
          .slice(1, run.map.forms + 1)
          .map(
            (k) =>
              '<button data-buy="' +
              k.id +
              '">' +
              token(k.id) +
              '<span>' +
              k.name +
              coin(k.cost) +
              '</span></button>'
          )
          .join('') +
        '</div><div class="description">' +
        kind.info +
        '</div>' +
        info;
    } else {
      const cost = run.price(id, t.type);
      body =
        '<p>' +
        kind.info +
        '</p>' +
        info +
        (Number.isFinite(cost)
          ? '<small>Next level</small><p>' +
            describe(stats(t.type, t.level + 1)) +
            '</p>' +
            '<button class="primary buy" data-buy="' +
            t.type +
            '">Upgrade' +
            coin(cost) +
            '</button>'
          : '<small>Fully grown</small>');
    }
    card.innerHTML = heading + body + sell;
    const description = card.querySelector('.description');
    if (description)
      for (const button of card.querySelectorAll('[data-buy]')) {
        const type = Number(button.dataset.buy);
        button.onpointerenter = button.onfocus = () => {
          description.textContent = towers[type].info;
          card.querySelector('.info').textContent = describe(stats(type));
        };
      }
    wallet();
    paint();
  }
  function clearHover() {
    hover = -1;
    tooltip('');
    ground.style.cursor = 'default';
  }
  function grow(id) {
    Forest.effect('grow', { x: x(id), y: y(id) });
    chime(440 + run.plants.get(id).level * 66);
    hud();
  }
  card.onclick = (e) => {
    const button = e.target.closest('button');
    if (!button || button.disabled) return;
    if (button.hasAttribute('data-close')) inspect(-1);
    else if (button.hasAttribute('data-sell')) {
      if (run.sell(selected)) {
        chime(247);
        inspect(-1);
        hud();
      }
    } else if (button.dataset.buy && run.upgrade(selected, Number(button.dataset.buy))) {
      grow(selected);
      inspect(selected);
    }
  };
  ground.onpointermove = (e) => {
    const id = Forest.pick(e);
    const t = run.plants.get(id),
      door = run.map.entrances.indexOf(id);
    const plan = run.phase === 'plan';
    let tip = '';
    if (t) tip = towers[t.type].name + (t.type ? ' · Level ' + (t.level + 1) : '') + '\n' + describe(t);
    else if (door !== -1)
      tip = 'Entrance ' + String.fromCharCode(65 + door) + ' · ' + (run.paths[door].length - 1) + ' steps';
    else if (id === gate) tip = 'The nest · ' + run.hp + '% health';
    else if (plan && run.previews.has(id)) {
      if (!run.previews.get(id)) {
        const letters = run.blocked
          .get(id)
          .map((at) => String.fromCharCode(65 + run.map.entrances.indexOf(at)));
        tip =
          run.paths.length === 1
            ? 'Keep a route open to the nest.'
            : 'Blocked entrance · ' + letters.join(', ');
      } else if (run.gold < towers[0].cost) tip = 'A bud costs 10 gold.';
      else if (run.previews.get(id) !== run.paths) {
        tip = run.previews
          .get(id)
          .flatMap((route, i) => {
            const before = run.paths[i].length - 1,
              after = route.length - 1;
            if (before === after) return [];
            const entrance = run.paths.length === 1 ? 'Route' : String.fromCharCode(65 + i);
            return [entrance + ' · ' + before + ' → ' + after + ' steps'];
          })
          .join('\n');
      }
    }
    tooltip(tip, e);
    if (hover === id) return;
    hover = id;
    ground.style.cursor = t
      ? 'pointer'
      : plan && run.previews.has(id)
        ? run.previews.get(id) && run.gold >= towers[0].cost
          ? 'crosshair'
          : 'not-allowed'
        : 'default';
    paint();
  };
  ground.onpointerleave = () => {
    clearHover();
    paint();
  };
  ground.onclick = (e) => {
    const id = Forest.pick(e);
    tooltip('');
    if (run.plants.has(id)) {
      inspect(selected === id ? -1 : id);
      return;
    }
    if (selected !== -1) inspect(-1);
    if (run.phase !== 'plan' || !run.previews.has(id)) return;
    if (!run.previews.get(id)) {
      notify('Blocked · every entrance needs an open route');
      return;
    }
    if (!run.plant(id)) {
      notify('You need 10 gold to plant');
      return;
    }
    clearHover();
    grow(id);
    paint();
  };
  ground.oncontextmenu = (e) => {
    e.preventDefault();
    inspect(-1);
  };
  $('undo').onclick = () => {
    if (run.undo()) {
      clearHover();
      inspect(-1);
      hud();
      Forest.clear();
      chime(294);
    }
  };

  function showMenu(visible) {
    if (run?.phase === 'fight') advance();
    clearHover();
    if (selected !== -1) inspect(-1);
    notify('');
    $('menu').hidden = !visible;
    $('return').hidden = !run;
    document.querySelector('main').classList.toggle('home', visible);
    if (visible) $(run ? 'return' : 'campaign').focus();
  }
  $('home').onclick = () => showMenu(true);
  $('return').onclick = () => showMenu(false);
  function load(id, mode = run?.difficulty || normal) {
    if (Updates.applyPending(id, mode.name)) return;
    if (panel.open) panel.close();
    run = new Run(id, event, mode);
    showMenu(false);
    accumulator = 0;
    last = performance.now();
    Forest.clear();
    inspect(-1);
    hud();
  }
  function advance() {
    if (!run.active && run.phase !== 'plan') {
      results();
      return;
    }
    if (run.start()) {
      clearHover();
      inspect(-1);
      notify('');
      chime(330, 0.55);
      chime(494, 0.7, 0.021);
    } else run.pause();
    last = performance.now();
    accumulator = 0;
    hud();
    paint();
  }
  $('start').onclick = advance;
  function setSpeed(n) {
    speed = n;
    for (const b of $('speeds').children)
      b.setAttribute('aria-pressed', String(Number(b.dataset.speed) === speed));
  }
  $('speeds').onclick = (e) => {
    if (e.target.dataset.speed) setSpeed(Number(e.target.dataset.speed));
  };
  function soundLabel() {
    $('sound').innerHTML = icon(sound ? 'sound-on' : 'sound-off');
    $('sound').setAttribute('aria-pressed', String(sound));
    if ($('audio')) $('audio').textContent = sound ? 'Sound on' : 'Sound off';
  }
  const soundKey = 'thornkeep.sound';
  try {
    sound = localStorage.getItem(soundKey) !== 'off';
  } catch {
    // Audio still works without browser storage.
  }
  soundLabel();
  $('sound').onclick = () => {
    sound = !sound;
    soundLabel();
    try {
      localStorage.setItem(soundKey, sound ? 'on' : 'off');
    } catch {
      // Keep the setting for this session.
    }
    chime(523);
  };
  $('fullscreen').onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      notify('Use your browser’s fullscreen shortcut.');
    }
  };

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
    panel.scrollTop = 0;
  }
  function campaign() {
    let id = run?.mapId || 0,
      mode = run?.difficulty || normal;
    const items = maps
      .map(
        (m, i) => `
      <button class="tile" data-map="${i}" ${unlocked(i) ? '' : 'disabled'}>
        <small>${pad(i + 1)}</small>
        <span><b>${m.name}</b><em>${m.entrances.length} ${m.entrances.length === 1 ? 'entrance' : 'entrances'} · ${m.forms} forms</em></span>
        <span></span>
      </button>`
      )
      .join('');
    const modes = difficulties.map((d) => `<button data-mode="${d.name}">${d.name}</button>`).join('');
    modal(
      'The Last Moth',
      'Campaign',
      `<p>Survive 20 waves on any difficulty to unlock the next clearing.</p>
      <div class="campaign">
        <div class="maps">${items}</div>
        <div class="setup">
          <canvas id="preview" width="500" height="260" aria-label="Opening routes"></canvas>
          <div class="row"><small>Difficulty</small><span class="end" id="health-scale"></span></div>
          <div class="modes" role="group" aria-label="Difficulty">${modes}</div>
          <div id="selection" aria-live="polite"></div>
          <button id="begin" class="primary">Start map</button>
        </div>
      </div>` + (saved ? '' : '<p>Scores are available only in this session.</p>')
    );
    function select() {
      for (const tile of panel.querySelectorAll('[data-map]')) {
        const i = Number(tile.dataset.map);
        const best = scores.get(mode)[i];
        tile.setAttribute('aria-pressed', String(i === id));
        tile.lastElementChild.textContent = tile.disabled
          ? 'Locked'
          : best
            ? 'Best ' + best + '%'
            : i === id
              ? 'Selected'
              : 'Open';
      }
      for (const b of panel.querySelectorAll('[data-mode]'))
        b.setAttribute('aria-pressed', String(b.dataset.mode === mode.name));
      $('health-scale').textContent = mode.health + '% enemy health';
      $('selection').textContent = maps[id].name + ' · ' + mode.name;
      $('preview').dataset.preview = id;
      Forest.preview($('preview'), maps[id]);
    }
    for (const tile of panel.querySelectorAll('[data-map]'))
      tile.onclick = () => {
        id = Number(tile.dataset.map);
        select();
      };
    for (const b of panel.querySelectorAll('[data-mode]'))
      b.onclick = () => {
        mode = difficultyNamed(b.dataset.mode);
        select();
      };
    $('begin').onclick = () => confirmMap(id, mode);
    panel.querySelector('.campaign').onkeydown = (e) => {
      if (e.key === 'Enter' && e.target.getAttribute('aria-pressed') === 'true') {
        e.preventDefault();
        if (!e.repeat) $('begin').click();
        return;
      }
      const step = { ArrowUp: -1, ArrowDown: 1, ArrowLeft: -1, ArrowRight: 1 }[e.key];
      if (!step) return;
      e.preventDefault();
      const vertical = e.key === 'ArrowUp' || e.key === 'ArrowDown';
      const next = vertical
        ? panel.querySelectorAll('.tile')[id + step]
        : panel.querySelectorAll('[data-mode]')[difficulties.indexOf(mode) + step];
      if (next && !next.disabled) {
        next.focus();
        next.click();
      }
    };
    select();
    panel.querySelector('.tile[aria-pressed="true"]').focus({ preventScroll: true });
  }
  $('campaign').onclick = $('maps').onclick = campaign;
  function canRestart() {
    const fresh = !run || (run.phase === 'plan' && !run.waveIndex && !run.plants.size && !run.history.length);
    return fresh || run.phase === 'won' || run.phase === 'lost';
  }
  function confirmMap(id, mode) {
    if (canRestart()) {
      load(id, mode);
      return;
    }
    const same = run.mapId === id;
    showMenu(false);
    modal(
      'Leave this run?',
      same ? 'Restart ' + run.map.name + '?' : 'Enter ' + maps[id].name + '?',
      '<p>This ends the current run. Your best scores stay saved.</p><div class="actions"><button data-dismiss>Keep playing</button>' +
        '<button class="primary" id="replace">' +
        (same ? 'Restart' : 'Change map') +
        '</button></div>'
    );
    $('replace').onclick = () => load(id, mode);
  }
  $('again').onclick = () => confirmMap(run.mapId, run.difficulty);
  $('preferences-menu').onclick = $('settings').onclick = () => {
    Updates.settings(modal, canRestart, () =>
      Updates.applyPending(atMenu() ? null : run.mapId, run?.difficulty.name)
    );
    $('audio').onclick = $('sound').onclick;
    $('display').onclick = $('fullscreen').onclick;
    soundLabel();
  };
  $('guide').onclick = $('help').onclick = () =>
    modal(
      'Thornkeep',
      'Protect the eggs',
      '<p><strong>Shape the trail.</strong> Enemies take the shortest gold route. Hover over an outlined square to see the route a new bud would create. Click to plant for 10 gold.</p>' +
        '<p><strong>Grow your defenses.</strong> Click a bud to choose a permanent form. A tower can see over other towers. Plant near a bend to hit enemies twice.</p>' +
        '<p><strong>Commit when ready.</strong> Undo freely during planning. Starting the wave locks the lanes. Defeats pay immediately. Survivors hurt the nest and pay at wave end.</p>' +
        '<p><strong>Pause to upgrade.</strong> You can specialize or strengthen towers even during combat. Sell between waves for 70% of committed gold, rounded down, plus everything spent in the current planning phase.</p>' +
        '<p>Finish 20 waves to unlock the next map. Losing all nest health ends the run. There are no wave retries.</p><hr>' +
        '<p><kbd>Space</kbd> Start / pause &nbsp; <kbd>1</kbd> <kbd>2</kbd> <kbd>4</kbd> Speed &nbsp; <kbd>Z</kbd> Undo</p>' +
        '<p><kbd>W</kbd> Waves &nbsp; <kbd>M</kbd> Sound &nbsp; <kbd>F</kbd> Fullscreen &nbsp; <kbd>Esc</kbd> Close</p>'
    );
  $('forecast').onclick = () => {
    const list = run.map.waves
      .map(({ roster, wave, title, budget }, i) => {
        const rows = roster
          .map((p) => {
            const resist = Object.entries(p.resist)
              .filter(([id]) => Number(id) <= run.map.forms)
              .map(
                ([id, f]) =>
                  '<span class="penalty">' +
                  token(Number(id)) +
                  towers[id].name +
                  (Number(id) === 6 ? ' slow' : '') +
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
              '<em>' +
              p.hp +
              ' health · ' +
              p.speed +
              ' tiles/s · ' +
              p.harm +
              ' nest damage</em>' +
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
          (i === 19 ? '<h3>' + title + '</h3>' : '') +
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
      '<p>Groups arrive in order, rotating between entrances. Penalties show which attacks each creature resists.</p>' +
        list
    );
    const current = panel.querySelector('.current');
    if (run.waveIndex > 1) panel.scrollTop = current.offsetTop - 45;
  };
  function results() {
    const won = run.phase === 'won';
    const next = run.mapId + 1;
    const best = scores.get(run.difficulty)[run.mapId];
    modal(
      run.map.name + ' · ' + run.difficulty.name + ' · Wave ' + (run.waveIndex + 1),
      won ? (run.hp === 100 ? 'A perfect defense' : 'The eggs are safe') : 'The nest has fallen',
      '<div class="record">' +
        run.hp +
        '%</div> Nest health remaining' +
        '<p>' +
        (won
          ? next < maps.length
            ? 'Next clearing · ' + maps[next].name
            : 'You cleared the final map.'
          : 'Start again from the first wave to protect the nest.') +
        '<br>Personal best · ' +
        (best ? best + '%' : 'No clear yet') +
        '</p>' +
        (saved ? '' : '<p>Scores are available only in this session.</p>') +
        '<div class="actions"><button data-campaign>Maps</button><button data-load="' +
        run.mapId +
        '">Play again</button>' +
        (won && next < maps.length
          ? '<button class="primary" data-load="' + next + '">Next map</button>'
          : '') +
        '</div>',
      false
    );
  }
  panel.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.hasAttribute('data-dismiss')) panel.close();
    else if (b.hasAttribute('data-campaign')) campaign();
    else if (b.dataset.load !== undefined) load(Number(b.dataset.load));
  };
  document.addEventListener('keydown', (e) => {
    if (panel.open || e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
    const key = e.key.toLowerCase();
    if (atMenu()) {
      if (key === 'escape' && run) showMenu(false);
      if (key === 'arrowup' || key === 'arrowdown') {
        const items = [...$('menu').querySelectorAll('button:not([hidden])')];
        const next = items.indexOf(document.activeElement) + (key === 'arrowup' ? -1 : 1);
        items[(next + items.length) % items.length].focus();
      }
      if (key === '?') $('guide').click();
      if (key === 'm') $('sound').click();
      if (key === 'f') $('fullscreen').click();
    } else if (key === ' ') {
      e.preventDefault();
      advance();
    } else if (key === 'escape') {
      if (selected === -1) showMenu(true);
      else inspect(-1);
    } else if (['1', '2', '4'].includes(key)) setSpeed(Number(key));
    else if (['z', 'w', 'm', 'f', '?'].includes(key))
      $({ z: 'undo', w: 'forecast', m: 'sound', f: 'fullscreen', '?': 'help' }[key]).click();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && run?.phase === 'fight') advance();
    last = performance.now();
  });

  function endWave() {
    clearHover();
    inspect(-1);
    hud();
    if (run.phase === 'plan') {
      notify(
        'Wave ' + run.waveIndex + ' cleared' + (run.paidLater ? ' · ' + run.paidLater + ' delayed gold' : '')
      );
      chime(659, 0.45);
      return;
    }
    if (run.phase === 'won') {
      const records = scores.get(run.difficulty);
      records[run.mapId] = Math.max(records[run.mapId], run.hp);
      try {
        localStorage.setItem(saveKey(run.difficulty), JSON.stringify(records));
      } catch {
        saved = false;
      }
      chime(523, 0.9);
      chime(784, 1, 0.025);
    }
    results();
  }
  function frame(now) {
    const dt = Math.max(0, Math.min((now - last) / 1000, 0.2));
    last = now;
    requestAnimationFrame(frame);
    if (atMenu()) return Forest.ambience(now / 1000);
    let animationTime = dt;
    if (run.phase === 'pause') animationTime = 0;
    if (run.phase === 'fight') {
      const gold = run.gold,
        hp = run.hp;
      animationTime = dt * speed;
      accumulator += animationTime;
      while (accumulator >= step && run.phase === 'fight') {
        run.tick();
        accumulator -= step;
      }
      if (run.phase !== 'fight') endWave();
      else if (gold !== run.gold || hp !== run.hp) wallet();
    }
    Forest.frame(run, now / 1000, animationTime);
  }
  $('grove').addEventListener('load', () => {
    paint();
    if ($('preview')) Forest.preview($('preview'), maps[Number($('preview').dataset.preview)]);
  });
  const initial = Updates.initialRun();
  if (Number.isInteger(initial?.mapId) && maps[initial.mapId] && unlocked(initial.mapId))
    load(initial.mapId, difficultyNamed(initial.difficulty));
  else showMenu(true);
  requestAnimationFrame(frame);
  document.documentElement.dataset.ready = 'yes';
})();
