// Both the game and its tests use this campaign. No network or module loader required.
const Campaign = ((enemy) => {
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
  // Beacons reach diagonally. Enemy routes still use only the four edges.
  const surrounding = neighbors.map((_, i) =>
    field.filter((n) => Math.max(Math.abs(x(i) - x(n)), Math.abs(y(i) - y(n))) === 1)
  );

  // Slots 9–15 in grove.webp are terrain and enemies. The second sheet starts at 16.
  const towers = [
    ['Bud', 10, 'Hits the enemy closest to the eggs. Choose a permanent form or keep this small bud.'],
    ['Guard', 20, 'Fires at the leader. Each kill earns a shot at the next enemy until the chain ends.'],
    [
      'Focus',
      30,
      'Locks onto the toughest enemy. Damage builds for 3 seconds and resets when the lock breaks.',
    ],
    [
      'Mortar',
      25,
      'Marks the densest group. The blast lands 0.65 seconds later. Slow runners to keep them inside.',
    ],
    [
      'Beam',
      25,
      'Fires through the leader to the far edge of the map. Line up a straight lane to hit the whole column.',
    ],
    [
      'Venom',
      15,
      'Poisons fresh targets first. A second hit deals the remaining poison damage at once and renews it.',
    ],
    [
      'Frost',
      20,
      'Chills enemies within 1.5 tiles of impact. The slow follows them out of range. Only the strongest applies.',
    ],
    [
      'Bloom',
      25,
      'Deaths in range burst into petals. Each burst kill continues the chain, even beyond the tower’s reach.',
    ],
    [
      'Beacon',
      30,
      'Speeds up all eight surrounding towers, including diagonals. Only the strongest bonus applies. No attack.',
    ],
    [
      'Reaper',
      20,
      'Targets the enemy with the least health. Wounded enemies take extra damage at half health or less.',
      16,
    ],
    [
      'Thunder',
      30,
      'Strikes the leader. Lightning jumps to the nearest unhit enemy, even across lanes or beyond reach.',
      17,
    ],
    [
      'Flytrap',
      30,
      'Swallows one Cinder mite or Pale runner whole, then digests it. Ignores larger enemies.',
      18,
    ],
    [
      'Hawkeye',
      30,
      'Targets the farthest enemy on the map. Every tile of distance adds damage. Try a distant corner.',
      19,
    ],
  ].map(([name, cost, info, sprite], id) => ({ name, cost, info, id, sprite: sprite ?? id }));

  const upgradeCosts = [20, 30, 40, 60];
  // The first branch keeps the original specialization. Both cost the same.
  const branches = [
    null,
    [
      ['Volley', 'Chain extra shots on kills.'],
      ['Heavy', 'Slower, heavy hits with no follow-ups.'],
    ],
    [
      ['Surge', 'Build a higher peak on one target.'],
      ['Memory', 'Keep charge briefly between locks at a lower peak.'],
    ],
    [
      ['Crater', 'Cover a wider area.'],
      ['Barrage', 'Smaller, faster blasts land sooner.'],
    ],
    [
      ['Prism', 'Widen the beam to catch loose groups.'],
      ['Pierce', 'Narrow beam gains damage with each enemy pierced.'],
    ],
    [
      ['Spores', 'Spread poison to a neighbor on death.'],
      ['Toxin', 'Concentrate stronger poison on the toughest target.'],
    ],
    [
      ['Winter', 'Stronger, longer slow.'],
      ['Mist', 'Chill a larger area with a lighter slow.'],
    ],
    [
      ['Meadow', 'Spread bursts farther.'],
      ['Briar', 'Smaller, harder-hitting bursts.'],
    ],
    [
      ['Chorus', 'Boost all adjacent attackers.'],
      ['Solo', 'Give the most expensive adjacent attacker a larger boost.'],
    ],
    [
      ['Harvest', 'Deal more damage below half health.'],
      ['Cull', 'Start finishing sooner with a smaller bonus.'],
    ],
    [
      ['Chain', 'Jump to more enemies.'],
      ['Bolt', 'Hit fewer enemies with stronger strikes.'],
    ],
    [
      ['Hunger', 'Digest prey faster.'],
      ['Vines', 'Catch prey farther away but digest slowly.'],
    ],
    [
      ['Horizon', 'Gain more damage per tile.'],
      ['Patrol', 'Shoot faster with less distance bonus.'],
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
        s.beamWidth = 0.72;
        s.pierce = 0.12 + 0.06 * skill;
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
        s.solo = true;
        s.haste *= 2;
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
        return { range: Infinity, damage: hit(14), rate: 0.65, beamWidth: 0.84 * (1 + 0.25 * skill) };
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
        return { range: 1, haste: 0.3 + 0.15 * level };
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

  function describe(t) {
    const percent = (n) => Math.round(n * 100) + '%';
    const number = (n) => Number(n.toFixed(2));
    if (t.haste)
      return [
        '+' +
          percent(t.haste) +
          (t.solo ? ' fire rate on one neighbor' : ' fire rate on all 8 surrounding tiles'),
      ];
    if (t.digest)
      return ['Instant kill · ' + number(t.range) + ' reach', 'Digests for ' + t.digest + ' seconds'];
    const attack = [
      t.damage + ' damage',
      number(t.rate) + '/s',
      t.range === Infinity ? 'whole map' : number(t.range) + ' reach',
    ].join(' · ');
    if (t.followUps === 0) return [attack, 'One heavy shot'];
    if (t.followUps)
      return [attack, 'Up to ' + t.followUps + ' follow-up shot' + (t.followUps > 1 ? 's' : '')];
    if (t.memory) return [attack, t.max + '× peak · hold charge for ' + t.memory + 's'];
    if (t.max) return [attack, t.max + '× at full charge · ' + t.damage * t.max + ' damage'];
    if (t.pierce) return [attack, '+' + percent(t.pierce) + ' per enemy pierced, up to 5'];
    if (t.beamWidth) return [attack, 'Beam width · ' + number(t.beamWidth) + ' tiles'];
    if (t.dot)
      return [
        attack,
        t.dot + ' poison/s for ' + t.duration + ' seconds' + (t.spread ? ' · ' + t.spread + ' spread' : ''),
      ];
    if (t.slow && t.blast > 1.5)
      return [attack, percent(t.slow) + ' slow for 2.5s · ' + number(t.blast) + ' radius'];
    if (t.slow) return [attack, percent(t.slow) + ' slow for ' + t.duration + ' seconds'];
    if (t.burst) return [attack, t.burst + ' burst damage · ' + t.blast + ' tile radius'];
    if (t.blast) return [attack, 'Blast radius · ' + t.blast + ' tiles · ' + t.delay + 's delay'];
    if (t.finisher)
      return [
        attack,
        '+' + percent(t.finisher) + ' damage at ' + percent(t.threshold || 0.5) + ' health or less',
      ];
    if (t.jumps) return [attack, t.jumps + ' jumps · up to ' + t.jumpRange + ' tiles each'];
    if (t.perTile) return [attack, '+' + percent(t.perTile) + ' damage per tile'];
    return [attack];
  }

  function upgradeLabel(t) {
    const next = t.level + 2;
    return 'Level ' + next + (next === 3 || next === 5 ? ' · Skill upgrade' : '');
  }

  // Highlight the skill when it improves. Details still shows both full stat lines.
  function upgradeChange(t) {
    const next = stats(t.type, t.level + 1, t.branch);
    const change = (key, unit, format = (n) => +n.toFixed(2)) =>
      format(t[key]) + ' → ' + format(next[key]) + ' ' + unit;
    const pct = (n) => Math.round(n * 100) + '%';
    if (t.haste) return change('haste', 'speed', pct);
    if (t.memory !== next.memory) return change('memory', 's memory');
    if (t.threshold !== next.threshold) return change('threshold', 'threshold', pct);
    if (t.pierce !== next.pierce) return change('pierce', 'piercing', pct);
    if (t.slow && t.slow !== next.slow) return change('slow', 'slow', pct);
    if (t.branch === 2 && (t.type === 3 || t.type === 12) && t.rate !== next.rate)
      return change('rate', 'shots/s');
    if (t.branch === 2 && t.dot) return change('dot', 'poison/s');
    if (t.branch === 2 && t.burst) return change('burst', 'burst damage');
    if (t.digest) return t.digest === next.digest ? change('range', 'reach') : change('digest', 's digest');
    if (t.followUps !== next.followUps) return change('followUps', 'follow-ups');
    if (t.max !== next.max) return change('max', '× charge');
    if (t.blast !== next.blast) return change('blast', 'radius');
    if (t.beamWidth !== next.beamWidth) return change('beamWidth', 'width');
    if (t.duration !== next.duration) return change('duration', 's poison');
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
  function map(name, title, forms, doors, nest, rocks, pools, order, finale, tint) {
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
      title,
      forms,
      entrances,
      stone,
      water,
      gate,
      open: openTiles(build, entrances, gate),
      build,
      order: order.split(' '),
      finale,
      tint,
    };
  }
  const maps = [
    map(
      'First Hollow',
      'The Ember chain',
      3,
      [[left, 9]],
      [right, 1],
      [
        [3, 3, 2],
        [8, 4, 3, 1],
        [14, 9, 2],
      ],
      [
        [5, 8, 2],
        [11, 2, 2],
      ],
      'a a r a ar s a escort b ar f r rb escort ss b rr ab br',
      'A',
      '#183325'
    ),
    map(
      'Glasswater',
      'The Hive Queen',
      5,
      [[right, 1]],
      [left, 9],
      [
        [3, 7, 3],
        [8, 5, 4],
        [12, 7, 2, 1],
        [15, 3, 2],
      ],
      [
        [5, 2, 4, 1],
        [9, 9, 3],
        [13, 1, 2, 1],
      ],
      'r a ar r s a rr escort b n ab f rb s c ar br n f',
      'F',
      '#14557c'
    ),
    map(
      'Split Root',
      'The Old Hart',
      7,
      [
        [left, 8],
        [3, -1],
      ],
      [right, 4],
      [
        [5, 3, 3, 1],
        [6, 9, 2],
        [12, 4, 2, 1],
        [14, 7, 2],
      ],
      [
        [7, 6, 3],
        [9, 1, 2],
        [11, 9, 2],
      ],
      'a r ar s a rs r escort b rr t ab f flank a br n ab ss',
      'S',
      '#324070'
    ),
    map(
      'Emberfen',
      'The Crown eater',
      9,
      [
        [right, 9],
        [12, -1],
      ],
      [left, 3],
      [
        [3, 6, 3],
        [7, 4, 3, 1],
        [14, 3, 3, 1],
        [11, 8, 2],
      ],
      [
        [4, 9, 2],
        [8, 2, 3],
        [13, 7, 2],
      ],
      'ar a s r escort rs b a rr ab v r b flank c br f ss n',
      'k',
      '#924923'
    ),
    map(
      'Hush Lake',
      'The Silk Matriarch',
      11,
      [
        [right, 2],
        [12, height],
        [left, 2],
      ],
      [left, 8],
      [
        [5, 5, 2, 1],
        [10, 8, 2],
        [14, 4, 3],
        [14, 5],
      ],
      [
        [7, 3, 3],
        [8, 4, 3, 1],
        [9, 5, 3],
        [13, 7, 2],
        [12, 1, 2],
      ],
      'ar r s a escort rr b rs w rb t ab r br f n b w c',
      'W',
      '#134661'
    ),
    map(
      'Last Light',
      'The eclipse',
      12,
      [
        [left, 10],
        [4, -1],
        [8, height],
      ],
      [right, 6],
      [
        [5, 3, 2, 1],
        [8, 8, 3],
        [13, 4, 2],
        [15, 1, 2, 1],
      ],
      [
        [6, 6, 2],
        [9, 2, 2, 1],
        [11, 5, 3, 1],
        [14, 8, 2],
      ],
      'r ar s rs a b rr escort ab ss flank n w br t f v c br',
      'k',
      '#642556'
    ),
  ];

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

  function bossPacks(key, flank = false, segments = 6) {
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
    const map = maps[m],
      last = i === 19;
    const packs = last ? bossPacks(map.finale, m === 5) : groups[map.order[i]](i);
    const scale = (1 + m * 0.085) * (last && m === 0 ? 0.85 : 1);
    return expandWave(
      map,
      i,
      difficulty,
      packs,
      26 + 2 * i,
      baseHealth(i) * scale,
      m,
      last ? map.title : undefined
    );
  }

  // Both modes expand a wave once so the forecast, combat and payouts agree.
  function expandWave(map, i, difficulty, packs, budget, health, tier, title = 'Wave ' + (i + 1), boss) {
    const count = packs.reduce((n, [size]) => n + size, 0);
    const wave = [],
      roster = [];
    let time = 0.4;
    for (const [size, key, spacing, delay, lane] of packs) {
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
      if (key === 'b' && !resist[3]) pack.phase = '50% HP · +30% speed';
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
    upgradeLabel,
    upgradeChange,
    difficulties,
    normal,
    difficultyNamed,
    mapFor,
  };
})(typeof module !== 'undefined' ? require('./enemies.js') : Enemies);
if (typeof module !== 'undefined') module.exports = Campaign;
