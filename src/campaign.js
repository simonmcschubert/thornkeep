// Both the game and its tests use this campaign. No network or module loader required.
const Campaign = (() => {
  const width = 19,
    height = 12;
  const cell = (x, y) => x + width * y;
  const x = (id) => id % width;
  const y = (id) => Math.floor(id / width);
  const gate = cell(18, 1);
  // The cutouts follow the roots, the water and the moth's wings.
  const contour = [
    [4, 14],
    [2, 18],
    [2, 18],
    [1, 18],
    [1, 18],
    [1, 18],
    [1, 18],
    [1, 18],
    [1, 18],
    [2, 17],
    [0, 16],
    [1, 15],
  ];
  const flatten = (rows, fn) => [].concat(...rows.map(fn));
  const field = flatten(contour, ([l, r], row) =>
    Array.from({ length: r - l + 1 }, (_, i) => cell(l + i, row))
  );
  const neighbors = Array.from({ length: width * height }, (_, i) =>
    [i + 1, i - width, i - 1, i + width].filter(
      (n) => field.includes(n) && Math.abs(x(i) - x(n)) + Math.abs(y(i) - y(n)) === 1
    )
  );

  // Each attack has one automatic targeting rule. Sprite indices correspond to grove.webp.
  const towers = [
    ['Bud', 10, 'Hits the enemy closest to the eggs. Choose a permanent form or keep this small bud.'],
    ['Guard', 20, 'Rapid single hits. Targets the enemy closest to the eggs. Each level extends its reach.'],
    [
      'Focus',
      30,
      'Locks onto the toughest enemy. Damage builds for 3 seconds, then stays high until the target is lost.',
    ],
    ['Mortar', 25, 'Aims at the densest group. Bursts on that spot after 0.65 seconds. Runners may escape.'],
    ['Beam', 25, 'Fires toward the leader, piercing all enemies along that line. Aim down a straight lane.'],
    [
      'Venom',
      15,
      'Poisons fresh targets first. The poison keeps working outside its reach. Hits refresh it.',
    ],
    ['Frost', 20, 'Slows every enemy in range and fires a weak shot. Only the strongest slow applies.'],
    ['Bloom', 25, 'Fires a weak shot. Deaths in range cause bursts that can chain. Strongest Bloom wins.'],
    ['Beacon', 30, 'Hastens the four towers sharing an edge. Only the strongest bonus applies. No attack.'],
  ].map(([name, cost, info], id) => ({ name, cost, info, id }));

  const upgradeCosts = [20, 30, 40, 60];
  // Level 0 is the new specialization. Levels 1–4 have no further branching.
  function stats(type, level = 0) {
    const power = [1, 1.88, 3.3, 5.25, 8.5][level];
    const hit = (n) => Math.round(n * power);
    switch (type) {
      case 0:
        return { range: 2.25, damage: 10, rate: 1 };
      case 1:
        return {
          range: 2.7 + level * 0.16,
          damage: Math.round(hit(23) / (1 + level * 0.12)),
          rate: 1.55 * (1 + level * 0.12),
        };
      case 2:
        return { range: 3.1, damage: hit(7), rate: 3, max: 5 };
      case 3:
        return { range: 3.55, damage: hit(50), rate: 0.61, blast: 1.24 };
      case 4:
        return { range: 4.15, damage: hit(28), rate: 1.02 };
      case 5:
        return { range: 2.55, damage: hit(6), rate: 1.35, dot: hit(12), duration: 4 };
      case 6:
        return { range: 2.25, damage: hit(10), rate: 1, slow: 0.25 + 0.09 * level };
      case 7:
        return { range: 2.65, damage: hit(10), rate: 1, burst: hit(31), blast: 1.45 };
      case 8:
        return { range: 1, haste: 0.3 + 0.15 * level };
    }
  }

  const species = {
    a: { name: 'Cinder mite', sprite: 12, hp: 1, speed: 1.32, harm: 5 },
    r: { name: 'Pale runner', sprite: 13, hp: 0.72, speed: 2.36, harm: 6 },
    s: { name: 'Briar stag', sprite: 14, hp: 3.75, speed: 1.06, harm: 14 },
    b: { name: 'Ironhorn', sprite: 15, hp: 9, speed: 0.83, harm: 25 },
    k: { name: 'Crown eater', sprite: 15, hp: 29, speed: 0.67, harm: 55 },
  };

  // A line of water or fallen stones is a natural anchor for a turn.
  function map(name, title, forms, doors, rocks, pools, order, finale, tint) {
    const line = (groups) =>
      flatten(groups, ([c, r, n = 1, dy = 0]) =>
        Array.from({ length: n }, (_, i) => cell(c + (dy ? 0 : i), r + dy * i))
      );
    const entrances = [cell(0, 10), ...doors.map(([c, r]) => cell(c, r))];
    const stone = line(rocks),
      water = line(pools);
    const open = field.filter((i) => !stone.includes(i) && !water.includes(i));
    const build = open.filter((i) => !entrances.includes(i) && i !== gate);
    return {
      name,
      title,
      forms,
      entrances,
      stone,
      water,
      open,
      build,
      order: order.split(' '),
      finale,
      tint,
    };
  }
  const maps = [
    map(
      'First Hollow',
      'The iron procession',
      3,
      [],
      [
        [3, 3, 2],
        [8, 4, 3, 1],
        [14, 9, 2],
      ],
      [
        [5, 8, 2],
        [11, 2, 2],
      ],
      'a a r a ar s a rs b ar as r rb as ss b rr ab br',
      '2s 2b 3s 1b',
      '#183325'
    ),
    map(
      'Glasswater',
      'A white tide',
      5,
      [],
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
      'r a ar r s a rr as b rs ab rr rb s ss ar br a rb',
      '14r 5s 18r',
      '#14557c'
    ),
    map(
      'Split Root',
      'The twin hunt',
      7,
      [[1, 3]],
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
      'a r ar s a rs r as b rr ss ab r rb a br rs ab ss',
      '7s 12a 8r 2b',
      '#324070'
    ),
    map(
      'Emberfen',
      'The crown eater',
      8,
      [[9, 11]],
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
      'ar a s r as rs b a rr ab ss r b rb as br a ss ab',
      '3s 1k 9r 9a',
      '#924923'
    ),
    map(
      'Hush Lake',
      'The long night',
      8,
      [
        [2, 2],
        [18, 6],
      ],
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
      'ar r s a as rr b rs a rb ss ab r br a ar b rs rb',
      '15a 8r 5s 3b 12r',
      '#134661'
    ),
    map(
      'Last Light',
      'The eclipse',
      8,
      [
        [7, 0],
        [10, 11],
      ],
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
      'r ar s rs a b rr as ab ss rb a b br rs ab r ss br',
      '2b 12r 1k 5s 12a',
      '#642556'
    ),
  ];

  // Each map has a fixed score. Group symbols are expanded before planning starts.
  const groups = {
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
    as: (i) => [
      [6 + Math.floor(i / 2), 'a', 0.49],
      [2 + Math.floor(i / 6), 's', 1.65],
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

  function makeWave(m, i, difficulty) {
    const map = maps[m],
      last = i === 19;
    const packs = last
      ? map.finale.split(' ').map((g) => [parseInt(g), g.slice(-1), g.endsWith('r') ? 0.46 : 0.91])
      : groups[map.order[i]](i);
    const count = packs.reduce((n, [size]) => n + size, 0);
    const budget = 26 + 2 * i;
    const wave = [],
      roster = [];
    let time = 0.4;
    for (const [size, key, spacing] of packs) {
      const kind = species[key];
      const resist = {};
      if (i >= 4 || m >= 2) {
        if (key === 's') resist[1] = 0.28;
        if (key === 'r') resist[6] = 0.4;
        if (key === 'b' || key === 'k') {
          resist[3] = 0.45;
          resist[7] = 0.35;
        }
        if (key === 'a' && m >= 1) resist[2] = 0.35;
        if ((key === 's' || key === 'k') && m >= 2) resist[5] = 0.45;
        if (key === 'r' && m >= 3 && i >= 8) resist[4] = 0.3;
      }
      const openingFinale = last && m === 0;
      const base = Math.round(
        (22 + 4.4 * i + 1.04 * i * i) * kind.hp * (1 + m * 0.085) * (openingFinale ? 0.85 : 1)
      );
      const hp = Math.round((base * difficulty.health) / 100);
      const pack = Object.assign({}, kind, { hp, key, resist, size });
      roster.push(pack);
      for (let j = 0; j < size; j++) {
        const n = wave.length;
        const door = (i + n) % map.entrances.length;
        const bounty = Math.floor(((n + 1) * budget) / count) - Math.floor((n * budget) / count);
        wave.push(Object.assign({}, pack, { door, bounty, time }));
        time += spacing;
      }
      time += 1.2;
    }
    return { wave, roster, budget, title: last ? map.title : 'Wave ' + (i + 1) };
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
    x,
    y,
    gate,
    neighbors,
    maps,
    towers,
    upgradeCosts,
    stats,
    difficulties,
    normal,
    difficultyNamed,
    mapFor,
  };
})();
if (typeof module !== 'undefined') module.exports = Campaign;
