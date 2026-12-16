// Both the game and its tests use this campaign. No network or module loader required.
const Campaign = ((enemy, clearings) => {
  const { species, bosses, swarmSize } = enemy;
  const width = 18,
    height = 11;
  // The forest margins fit two steps on each side and one above and below.
  // Off-board trails run straight to the edge, never along it.
  const left = -2,
    right = width + 1;
  const stride = width + 4;
  const cell = (x, y) => x + 2 + stride * (y + 1);
  const x = (id) => (id % stride) - 2;
  const y = (id) => Math.floor(id / stride) - 1;
  const edgeTile = (id) =>
    cell(Math.max(0, Math.min(width - 1, x(id))), Math.max(0, Math.min(height - 1, y(id))));
  const flatten = (rows, fn) => [].concat(...rows.map(fn));
  const field = Array.from({ length: width * height }, (_, i) => cell(i % width, Math.floor(i / width)));
  const neighbors = Array.from({ length: stride * (height + 2) }, (_, i) => {
    if (y(i) === -1) return [i + stride];
    if (y(i) === height) return [i - stride];
    if (x(i) === left) return [i + 1];
    if (x(i) === right) return [i - 1];
    if (x(i) === -1 || x(i) === width) return [i - 1, i + 1];
    return [i + 1, i - stride, i - 1, i + stride];
  });
  // Bramble reaches diagonally. Enemy routes still use only the four edges.
  const surrounding = neighbors.map((_, i) =>
    field.filter((n) => Math.max(Math.abs(x(i) - x(n)), Math.abs(y(i) - y(n))) === 1)
  );

  // The plants occupy the first thirteen slots of the botanical sheet.
  const towers = [
    ['Bud', 10, 'Attacks the enemy closest to the base. Upgrade the Bud to choose a tower type.'],
    ['Guard', 20, 'Attacks the enemy closest to the base. Each kill can trigger another shot.'],
    [
      'Focus',
      30,
      'Targets the enemy with the most health. Damage builds over 3 seconds and resets when the target changes.',
    ],
    [
      'Mortar',
      25,
      'Aims at the largest group of enemies. The blast hits that spot 0.65 seconds later.',
    ],
    [
      'Bramble',
      25,
      'Hits each enemy entering any of the 8 surrounding tiles. Bend the path around Bramble for more hits.',
    ],
    [
      'Venom',
      15,
      'Prefers enemies without poison. A repeat hit deals the remaining damage and renews the poison.',
    ],
    [
      'Frost',
      20,
      'Slows enemies within 1.5 tiles of each hit, even after they leave range. Only the strongest effect applies.',
    ],
    [
      'Bloom',
      25,
      'Enemies killed in range explode. Each explosion can trigger another, even outside the tower’s range.',
    ],
    [
      'Moonflower',
      30,
      'Shoots the enemy closest to the base. Inside the circle, enemies take more damage and effects last longer.',
    ],
    [
      'Reaper',
      20,
      'Targets the enemy with the least health. Deals extra damage at half health or less.',
    ],
    [
      'Thunder',
      30,
      'Hits the enemy closest to the base. Lightning jumps to the nearest enemy it hasn’t hit, even out of range.',
    ],
    [
      'Flytrap',
      30,
      'Swallows a Cinder mite or Pale runner, then waits to digest it. Ignores other enemies.',
    ],
    [
      'Hawkeye',
      30,
      'Targets the enemy farthest from the tower. Each tile of distance adds damage.',
    ],
  ].map(([name, cost, info], id) => ({ name, cost, info, id, sprite: id }));

  const upgradeCosts = [20, 30, 40, 60];
  // The first branch keeps the original specialization. Both cost the same.
  const branches = [
    null,
    [
      ['Volley', 'Each kill can trigger another shot.'],
      ['Heavy', 'Fire more slowly and hit harder. Kills give no extra shots.'],
    ],
    [
      ['Surge', 'Deal more damage at full charge.'],
      ['Memory', 'Keep charge briefly between enemies. Full charge deals less damage.'],
    ],
    [
      ['Crater', 'Increase the blast radius.'],
      ['Barrage', 'Fire more often. Smaller blasts land sooner and deal less damage.'],
    ],
    [
      ['Barbs', 'Each repeat hit on the same enemy adds damage, up to 4 times.'],
      ['Snare', 'Each thorn also slows its victim for one second.'],
    ],
    [
      ['Spores', 'When a poisoned enemy dies, spread its poison to a nearby enemy.'],
      ['Toxin', 'Use stronger poison on the enemy with the most health.'],
    ],
    [
      ['Winter', 'Slow enemies more and for longer.'],
      ['Mist', 'Slow enemies in a larger area, but reduce their speed less.'],
    ],
    [
      ['Meadow', 'Increase the explosion radius.'],
      ['Briar', 'Deal more damage in a smaller explosion.'],
    ],
    [
      ['Radiance', 'Increase the damage allies deal inside the circle.'],
      ['Halo', 'Spread pollen and shoot over a wider area.'],
    ],
    [
      ['Harvest', 'Deal more damage to enemies at half health or less.'],
      ['Cull', 'Start dealing bonus damage earlier, with a smaller bonus.'],
    ],
    [
      ['Chain', 'Jump to more enemies.'],
      ['Bolt', 'Hit fewer enemies with stronger strikes.'],
    ],
    [
      ['Hunger', 'Digest enemies faster.'],
      ['Vines', 'Swallow enemies from farther away. Digestion takes 5 seconds.'],
    ],
    [
      ['Horizon', 'Gain more damage per tile.'],
      ['Patrol', 'Fire faster, but gain less damage per tile.'],
    ],
  ];
  function branchInfo(t) {
    return t.branch ? branches[t.type][t.branch - 1] : [towers[t.type].name, towers[t.type].info];
  }
  function stats(type, level = 0, branch = 1) {
    const s = baseStats(type, level);
    if (!type || !level) return s;
    const skill = Math.floor(level / 2);
    if (branch === 1) {
      if (type === 5) s.spread = 1.5 + 0.25 * skill;
      return s;
    }
    switch (type) {
      case 1:
        s.followUps = 0;
        s.rate = 0.9;
        s.damage = Math.round(s.damage * (2 + 0.42 * skill));
        break;
      case 2:
        s.max = 4;
        s.memory = 1 + skill;
        break;
      case 3:
        s.blast = 1.2;
        s.rate = 0.9 + 0.15 * skill;
        s.damage = Math.round(s.damage * 0.68);
        s.delay = 0.35;
        break;
      case 4:
        s.barbs = 0;
        s.snare = (20 + 10 * skill) / 100;
        break;
      case 5:
        s.concentrate = true;
        s.duration = 4;
        s.dot = Math.round(s.dot * (1.3 + 0.2 * skill));
        break;
      case 6:
        s.slow = 0.35;
        s.duration = 2.5;
        s.blast = 2.1 + 0.4 * skill;
        break;
      case 7:
        s.blast = 1.2;
        s.burst = Math.round(s.burst * (1.4 + 0.3 * skill));
        break;
      case 8:
        s.pollen = 0.2;
        s.range = 3.75 + 0.5 * skill;
        break;
      case 9:
        s.threshold = 0.7 + 0.1 * skill;
        s.finisher = 0.35;
        break;
      case 10:
        s.jumps = 1;
        s.damage = Math.round(s.damage * (1.5 + 0.35 * skill));
        break;
      case 11:
        s.digest = 5;
        s.range = 2.5 + 0.6 * skill;
        break;
      case 12:
        s.perTile = 0.04;
        s.rate = 0.77 + 0.15 * skill;
        break;
    }
    return s;
  }
  // Internal level 0 is displayed as level 1. Levels 3 and 5 trade some damage for stronger skills.
  function baseStats(type, level) {
    const skill = Math.floor(level / 2);
    const power = [1, 1.88, 3, 5.25, 7.75][level];
    const hit = (n) => Math.round(n * power);
    switch (type) {
      case 0:
        return { range: 2.25, damage: 10, rate: 1 };
      case 1:
        return {
          range: 2.7 + level * 0.16,
          damage: Math.round(hit(23) / (1 + level * 0.12)),
          rate: 1.55 * (1 + level * 0.12),
          followUps: 1 + skill,
        };
      case 2:
        return { range: 4.5 + level * 0.5, damage: hit(6), rate: 3, max: 5 + skill };
      case 3:
        return { range: 3.55, damage: hit(62), rate: 0.55, blast: 1.5 + 0.25 * skill, delay: 0.65 };
      case 4:
        return { range: Math.SQRT2, damage: hit(19), thorns: true, barbs: level ? (20 + 15 * skill) / 100 : 0 };
      case 5:
        return { range: 2.55, damage: hit(6), rate: 1.35, dot: hit(9), duration: 4 + skill };
      case 6:
        return {
          range: 2.75,
          damage: hit(8),
          rate: 0.8,
          blast: 1.5,
          slow: 0.45 + 0.05 * level,
          duration: 2.5 + 0.5 * skill,
        };
      case 7:
        return { range: 2.65, damage: hit(10), rate: 1, burst: hit(31), blast: 1.45 + 0.2 * skill };
      case 8:
        return { range: 3.25, damage: hit(16), rate: 1.1, pollen: level ? 0.3 + 0.1 * skill : 0.2, linger: 0.5 };
      case 9:
        return { range: 3, damage: hit(24), rate: 1.25, finisher: 0.5 + 0.25 * skill };
      case 10:
        return { range: 3.25, damage: hit(24), rate: 0.9, jumps: 2 + skill, jumpRange: 2.5 };
      case 11:
        return { range: 1.5 + 0.2 * level, digest: 5 - skill };
      case 12:
        return { range: Infinity, damage: hit(15), rate: 0.48, perTile: (10 + 5 * skill) / 100 };
    }
  }

  const countLabel = (n, one, many = one + 's') => n + ' ' + (n === 1 ? one : many);
  const lives = (n) => countLabel(n, 'life', 'lives');

  function describe(t) {
    const percent = (n) => Math.round(n * 100) + '%';
    const number = (n) => Number(n.toFixed(2));
    if (t.thorns) {
      const hit = t.damage + ' damage per step · 8 adjacent tiles';
      if (t.snare) return [hit, percent(t.snare) + ' slower for 1s'];
      if (t.barbs) return [hit, '+' + percent(t.barbs) + ' per repeat hit · up to 4'];
      return [hit];
    }
    if (t.digest)
      return ['Instant kill · range ' + number(t.range), 'Digests for ' + t.digest + ' seconds'];
    const attack = [
      t.damage + ' damage',
      countLabel(number(t.rate), 'shot') + '/s',
      t.range === Infinity ? 'whole map' : 'range ' + number(t.range),
    ].join(' · ');
    if (t.followUps === 0) return [attack, 'One heavy shot'];
    if (t.followUps) return [attack, 'Up to ' + countLabel(t.followUps, 'extra shot')];
    if (t.memory) return [attack, t.max + '× max damage · keeps charge for ' + t.memory + 's'];
    if (t.max) return [attack, t.max + '× at full charge · ' + t.damage * t.max + ' damage'];
    if (t.pollen)
      return [
        t.damage + ' damage · ' + number(t.rate) + '/s · ' + number(t.range) + ' tiles',
        '+' + percent(t.pollen) + ' ally damage · +' + percent(t.linger) + ' duration',
      ];
    if (t.dot)
      return [
        attack,
        t.dot + ' poison/s for ' + t.duration + ' seconds' + (t.spread ? ' · ' + t.spread + ' spread' : ''),
      ];
    if (t.slow && t.blast > 1.5)
      return [attack, percent(t.slow) + ' slower for 2.5s · ' + number(t.blast) + ' radius'];
    if (t.slow) return [attack, percent(t.slow) + ' slower for ' + t.duration + ' seconds'];
    if (t.burst) return [attack, t.burst + ' per blast · ' + t.blast + ' tile radius'];
    if (t.blast) return [attack, t.blast + ' tile radius · ' + t.delay + 's delay'];
    if (t.finisher)
      return [attack, '+' + percent(t.finisher) + ' damage at ≤' + percent(t.threshold || 0.5) + ' health'];
    if (t.jumps)
      return [attack, countLabel(t.jumps, 'jump') + ' · up to ' + t.jumpRange + ' tiles' + (t.jumps > 1 ? ' each' : '')];
    if (t.perTile) return [attack, '+' + percent(t.perTile) + ' damage per tile'];
    return [attack];
  }

  function upgradeLabel(t) {
    const next = t.level + 2;
    return 'Level ' + next + (next === 3 || next === 5 ? ' · Ability upgrade' : '');
  }

  // Highlight the skill when it improves. Details still shows both full stat lines.
  function upgradeChange(t) {
    const next = stats(t.type, t.level + 1, t.branch);
    const change = (key, unit, format = (n) => +n.toFixed(2)) =>
      format(t[key]) + ' → ' + format(next[key]) + ' ' + unit;
    const pct = (n) => Math.round(n * 100) + '%';
    if (t.barbs !== next.barbs) return change('barbs', 'repeat bonus', pct);
    if (t.snare !== next.snare) return change('snare', 'slow', pct);
    if (t.pollen !== next.pollen) return change('pollen', 'ally damage', pct);
    if (t.pollen && t.range !== next.range) return change('range', 'radius');
    if (t.memory !== next.memory) return change('memory', 's of charge');
    if (t.threshold !== next.threshold) return change('threshold', 'threshold', pct);
    if (t.slow && t.slow !== next.slow) return change('slow', 'slow', pct);
    if (t.branch === 2 && (t.type === 3 || t.type === 12) && t.rate !== next.rate)
      return change('rate', 'shots/s');
    if (t.branch === 2 && t.dot) return change('dot', 'poison/s');
    if (t.branch === 2 && t.burst) return change('burst', 'blast damage');
    if (t.digest) return t.digest === next.digest ? change('range', 'range') : change('digest', 's to digest');
    if (t.followUps !== next.followUps) return change('followUps', 'extra shots');
    if (t.max !== next.max) return change('max', '× charge');
    if (t.blast !== next.blast) return change('blast', 'radius');
    if (t.duration !== next.duration) return change('duration', 's of poison');
    if (t.finisher !== next.finisher) return change('finisher', 'bonus', pct);
    if (t.jumps !== next.jumps) return change('jumps', 'jumps');
    if (t.perTile !== next.perTile) return change('perTile', 'per tile', pct);
    return change('damage', 'damage');
  }

  function openTiles(build, entrances, gate) {
    const trails = [...entrances, gate]
      .filter((id) => x(id) === left || x(id) === right)
      .map((id) => neighbors[id][0]);
    return [...build, ...entrances, gate, ...trails];
  }

  // A line of water or fallen stones is a natural anchor for a turn.
  function map({ name, forms = 12, doors, nest, rocks, pools, order, finale, tint }, index) {
    const line = (groups) =>
      flatten(groups, ([c, r, n = 1, dy = 0]) =>
        Array.from({ length: n }, (_, i) => cell(c + (dy ? 0 : i), r + dy * i))
      );
    const entrances = doors.map(([c, r]) => cell(c, r));
    const gate = cell(...nest);
    const stone = line(rocks),
      water = line(pools);
    const build = field.filter((i) => !stone.includes(i) && !water.includes(i));
    return {
      name,
      boss: enemy.bossVariant(finale, 1 + Math.floor(index / bosses.length)),
      forms,
      entrances,
      stone,
      water,
      gate,
      open: openTiles(build, entrances, gate),
      build,
      order: order.split(' '),
      tint,
    };
  }
  const maps = clearings({ left, right, height }).map(map);

  // Each map has a fixed score. Group symbols are expanded before planning starts.
  // Packs specify count, species and spacing. Coordinated groups also set
  // a launch delay from the start of the wave and a lane relative to its lead.
  const groups = {
    f: () => [[swarmSize, 'f', 0, 0, 0]],
    n: (i) => [[3 + Math.floor(i / 4), 'n', 1.8]],
    t: (i) => [[4 + Math.floor(i / 3), 't', 1.2]],
    v: (i) => [[4 + Math.floor(i / 4), 'v', 1.55]],
    c: (i) => [[4 + Math.floor(i / 3), 'c', 1.4]],
    w: (i) => [
      [1, 'w', 0, 0, 0],
      [6 + Math.floor(i / 3), 'a', 0.52, 0.7, 0],
    ],
    escort: () => [
      [2, 's', 4, 0, 0],
      [3, 'a', 0.55, 0.55, 0],
      [3, 'a', 0.55, 4.55, 0],
    ],
    flank: () => [
      [1, 'b', 0, 0, 0],
      [7, 'r', 0.55, 7.7, 1],
    ],
    // Keep an escort on one route. Stagger the faster pack so it catches
    // the front line around the middle of an unmodified path.
    rush: (i) => [
      [1 + Math.floor(i / 7), 'b', 1.1, 0, 0],
      [6 + Math.floor(i / 2), 'r', 0.45, 9, 0],
    ],
    hive: (i) => [
      [1 + Math.floor(i / 5), 'b', 1.25, 0, 0],
      [swarmSize, 'f', 0, 8, 0],
    ],
    herd: (i) => [
      [2 + Math.floor(i / 4), 's', 1.1, 0, 0],
      [6 + Math.floor(i / 2), 'a', 0.42, 2, 0],
    ],
    silk: (i) => [
      [2 + Math.floor(i / 6), 'w', 1.7, 0, 0],
      [6 + Math.floor(i * 0.8), 'a', 0.38, 0.7, 0],
    ],
    feint: (i) => [
      [3 + Math.floor(i / 3), 'v', 0.8, 0, 0],
      [5 + Math.floor(i / 2), 'r', 0.45, 4, 0],
    ],
    bends: (i) => [
      [3 + Math.floor(i / 3), 't', 0.85, 0, 0],
      [3 + Math.floor(i / 3), 'v', 0.85, 1, 0],
    ],
    shell: (i) => [
      [1 + Math.floor(i / 7), 'b', 1.6, 0, 0],
      [3 + Math.floor(i / 2), 'c', 0.65, 4, 0],
    ],
    grove: (i) => [
      [2 + Math.floor(i / 3), 'n', 1.25, 0, 0],
      [3 + Math.floor(i / 3), 'c', 1.1, 0.6, 0],
    ],
    // Two entrances reward defenses that cover the paths before they merge.
    pincer: (i) => [
      [1 + Math.floor(i / 6), 'b', 1.65, 0, 0],
      [5 + Math.floor(i / 2), 'r', 0.45, 8, 1],
    ],
    a: (i) => [[9 + Math.floor(i * 0.55), 'a', 0.91]],
    r: (i) => [[8 + Math.floor(i * 0.52), 'r', 1.18]],
    s: (i) => [[3 + Math.floor(i / 4), 's', 2.4]],
    b: (i) => [
      [1 + Math.floor(i / 7), 'b', 4],
      [3 + (i % 4), 'a', 0.72],
    ],
    ar: (i) => [
      [6 + Math.floor(i / 2), 'a', 0.55],
      [4 + Math.floor(i / 3), 'r', 1],
    ],
    rs: (i) => [
      [2 + Math.floor(i / 5), 's', 1.55],
      [5 + Math.floor(i / 3), 'r', 0.72],
    ],
    rr: (i) => [[8 + i, 'r', 0.67]],
    rb: (i) => [
      [1 + Math.floor(i / 8), 'b', 2.1],
      [6 + Math.floor(i / 3), 'r', 0.75],
    ],
    ss: (i) => [[4 + Math.floor(i / 3), 's', 1.3]],
    ab: (i) => [
      [8 + Math.floor(i / 2), 'a', 0.42],
      [1 + Math.floor(i / 9), 'b', 2],
    ],
    br: (i) => [
      [6 + Math.floor(i / 2), 'r', 0.63],
      [2 + Math.floor(i / 11), 'b', 1.9],
    ],
  };
  const difficulties = [
    { name: 'Easy', health: 75 },
    { name: 'Normal', health: 100 },
    { name: 'Hard', health: 120 },
    { name: 'Expert', health: 140 },
  ];
  const normal = difficulties[1];
  const difficultyNamed = (name) => difficulties.find((d) => d.name === name) || normal;

  const baseHealth = (i) => 22 + 4.4 * i + 1.04 * i * i;

  function bossPacks({ key, segments = 6 }, flank = false) {
    switch (key) {
      case 'A':
        return [[segments, 'A', 0.48, 0, 0]];
      case 'S':
        return [
          [1, 'S', 0, 0, 0],
          [9, 'r', 0.6, 7.6, 1],
        ];
      case 'W':
        return [
          [1, 'W', 0, 0, 0],
          [10, 'a', 0.7, 1.1, 0],
        ];
      case 'k':
        if (flank)
          return [
            [1, 'k', 0, 0, 0],
            [10, 'r', 0.6, 10, 1],
          ];
    }
    return [[1, key, 0, 0, 0]];
  }

  function makeWave(m, i, difficulty) {
    const map = maps[m];
    const boss = i === map.order.length ? map.boss : null;
    const packs = boss ? bossPacks(boss, boss.bossLevel > 1) : groups[map.order[i]](i);
    // Keep the original ramp until all forms are available. Later bosses also gain
    // health and stronger abilities, so regular enemies grow more slowly.
    const scale = 1 + Math.min(m, 5) * 0.085 + Math.max(0, m - 5) * 0.015;
    return expandWave(
      map,
      i,
      difficulty,
      packs,
      26 + 2 * i,
      baseHealth(i) * scale * (boss && m === 0 ? 0.85 : 1),
      m,
      boss ? boss.name + ' · Level ' + boss.bossLevel : undefined,
      boss
    );
  }

  // Both modes expand a wave once so the forecast, combat and payouts agree.
  function expandWave(map, i, difficulty, packs, budget, health, tier, title = 'Wave ' + (i + 1), boss) {
    const count = packs.reduce((n, [size]) => n + size, 0);
    const wave = [],
      roster = [];
    let time = 0.4;
    for (const spec of packs) {
      const [size, key, spacing] = spec;
      // Qt 6.12 can reuse stale values when destructuring missing trailing elements.
      const delay = spec[3],
        lane = spec[4];
      if (delay !== undefined) time = 0.4 + delay;
      const kind = boss?.key === key ? boss : species[key];
      const resist = {};
      if (tier >= 0 && (i >= 4 || tier >= 2)) {
        if (key === 's') resist[1] = 0.28;
        if (key === 'r') resist[6] = 0.4;
        if (key === 'b' || key === 'k') {
          resist[3] = 0.45;
          resist[7] = 0.35;
        }
        if (key === 'a' && tier >= 1) resist[2] = 0.35;
        if ((key === 's' || key === 'k') && tier >= 2) resist[5] = 0.45;
        if (key === 'r' && tier >= 3 && i >= 8) resist[4] = 0.3;
      }
      const base = Math.round(health * kind.hp);
      const hp = Math.round((base * difficulty.health) / 100);
      const entry = lane === undefined ? undefined : (i + lane) % map.entrances.length;
      const pack = Object.assign({}, kind, { hp, key, resist, size, entry, time });
      if (kind.bossLevel > 1) {
        pack.baseHp = hp;
        pack.hp = Math.round((hp * (100 + 15 * (kind.bossLevel - 1))) / 100);
      }
      const laneName =
        entry === undefined && map.entrances.length > 1 ? 'Rotating' : String.fromCharCode(65 + (entry ?? 0));
      pack.speedLabel = key === 'f' ? '1.65–2' : String(kind.speed);
      pack.arrival = laneName + ' · ' + Number(time.toFixed(2)) + 's';
      if (key === 'b' && !resist[3]) pack.phase = 'Moves 30% faster at half health';
      roster.push(pack);
      for (let j = 0; j < size; j++) {
        const n = wave.length;
        const door = entry ?? (i + n) % map.entrances.length;
        const bounty = Math.floor(((n + 1) * budget) / count) - Math.floor((n * budget) / count);
        const unit = Object.assign({}, pack, { door, bounty, time });
        if (key === 'f') Object.assign(unit, { speed: enemy.glowflySpeed(j), index: j });
        if (key === 'A') unit.index = j;
        wave.push(unit);
        time += spacing;
      }
      time += 1.2;
    }
    wave.sort((a, b) => a.time - b.time);
    return { wave, roster, budget, title };
  }
  const waves = (id, difficulty) => Array.from({ length: 20 }, (_, w) => makeWave(id, w, difficulty));
  for (const [i, mapData] of maps.entries()) mapData.waves = waves(i, normal);
  function mapFor(id, difficulty) {
    if (difficulty === normal) return maps[id];
    return Object.assign({}, maps[id], { waves: waves(id, difficulty) });
  }
  return {
    width,
    height,
    cell,
    edgeTile,
    x,
    y,
    neighbors,
    field,
    left,
    right,
    openTiles,
    enemy,
    species,
    bosses,
    bossPacks,
    groups,
    baseHealth,
    expandWave,
    surrounding,
    maps,
    towers,
    upgradeCosts,
    branches,
    branchInfo,
    stats,
    describe,
    countLabel,
    lives,
    upgradeLabel,
    upgradeChange,
    difficulties,
    normal,
    difficultyNamed,
    mapFor,
  };
})(
  typeof module !== 'undefined' ? require('./enemies.js') : Enemies,
  typeof module !== 'undefined' ? require('./clearings.js') : Clearings
);
if (typeof module !== 'undefined') module.exports = Campaign;
