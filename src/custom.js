// One set of choices, map generator and wave schedule for both clients.
const Custom = ((game) => {
  const {
    Garden,
    field,
    neighbors,
    x,
    y,
    cell,
    edgeTile,
    left,
    right,
    width,
    height,
    openTiles,
    routes,
    towers,
    enemy,
    bossPacks,
    groups,
    baseHealth,
    expandWave,
  } = game;
  const density = { None: 0, Sparse: 9, Normal: 18, Dense: 30, 'Very dense': 44 };
  const basic = [
    ['difficulty', 'Difficulty', game.difficulties.map((d) => d.name)],
    ['waves', 'Waves', [5, 10, 15, 20, 30, 50, 100, 200]],
    ['obstacles', 'Obstacles', Object.keys(density)],
    ['entrances', 'Entrances', [1, 2, 3, 4]],
    ['terrain', 'Terrain', ['Mixed', 'Rocks', 'Water']],
  ];
  const advanced = [
    ['gold', 'Starting gold', [30, 50, 100, 200, 500]],
    ['health', 'Starting lives', [1, 25, 50, 100, 200]],
    ['income', 'Gold income', [50, 75, 100, 150, 200]],
    ['composition', 'Enemy mix', ['Balanced', 'Swarms', 'Fast', 'Heavy', 'Random']],
    ['boss', 'Boss waves', ['Off', 'Every 5', 'Every 10', 'Final only']],
    ['resistances', 'Enemy resistances', ['On', 'Off']],
    ['selling', 'Sell refund', [0, 100, 70, 50, 25]],
  ];
  function label(key, value) {
    if (key === 'selling' && !value) return 'None';
    return key === 'selling' || key === 'income' ? value + '%' : String(value);
  }
  const presets = {
    'Quick Play': { waves: 10 },
    'Maze Builder': { obstacles: 'None', gold: 200 },
    Overgrown: { obstacles: 'Dense', entrances: 3 },
    'Last Stand': { difficulty: 'Expert', health: 1 },
    Marathon: { waves: 200, boss: 'Every 10' },
  };
  const allTowers = towers.slice(1).map((t) => t.id);
  const randomSeed = () => Math.floor(Math.random() * 0x100000000);
  function defaults(seed = randomSeed()) {
    return Object.assign({}, Garden.defaults, {
      difficulty: 'Normal',
      waves: 20,
      obstacles: 'Normal',
      entrances: 1,
      terrain: 'Mixed',
      gold: 50,
      health: 100,
      income: 100,
      composition: 'Balanced',
      boss: 'Final only',
      resistances: 'On',
      selling: 100,
      towers: allTowers.slice(),
      seed,
    });
  }

  // Draw terrain and enemy groups from independent streams. Editing combat rules
  // leaves the preview alone and changing the map doesn't advance the wave stream.
  function picker(seed) {
    return (items) => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return items[Math.floor((seed / 0x100000000) * items.length)];
    };
  }

  const distance = (a, b) => Math.abs(x(a) - x(b)) + Math.abs(y(a) - y(b));
  // Large nests fit the side margins. Burrows also fit above and below the field.
  const side = (col) => Array.from({ length: height - 2 }, (_, row) => cell(col, row + 1));
  const nests = [...side(right), ...side(left)];
  const burrows = [
    ...nests,
    ...Array.from({ length: width }, (_, col) => cell(col, -1)),
    ...Array.from({ length: width }, (_, col) => cell(col, height)),
  ];
  function layout(s) {
    const pick = picker(s.seed);
    const gate = nests[s.seed % nests.length];
    const entrances = [];
    let choices = burrows.filter((id) => distance(edgeTile(id), edgeTile(gate)) >= 13);
    while (entrances.length < s.entrances) {
      const door = pick(choices);
      entrances.push(door);
      choices = choices.filter((id) => distance(edgeTile(door), edgeTile(id)) >= 4);
    }
    const stone = [],
      water = [];
    const map = {
      name: 'Custom Game',
      tint: '#24493b',
      gate,
      entrances,
      stone,
      water,
      open: openTiles(field, entrances, gate),
    };
    const edges = [gate, ...entrances].map(edgeTile);
    const candidates = new Set(field.filter((id) => !edges.includes(id)));
    // Grow small groups of adjacent tiles. Reject any tile that seals an entrance.
    let remaining = density[s.obstacles];
    while (remaining && candidates.size) {
      const pool = s.terrain === 'Water' || (s.terrain === 'Mixed' && stone.length > water.length);
      let at = pick(Array.from(candidates));
      const size = pick([2, 3, 4]);
      for (let n = 0; n < size && remaining && at !== undefined; n++) {
        candidates.delete(at);
        if (!routes(map, new Set(), at)) break;
        map.open = map.open.filter((id) => id !== at);
        (pool ? water : stone).push(at);
        remaining--;
        at = pick(neighbors[at].filter((id) => candidates.has(id)));
      }
    }
    map.build = field.filter((id) => !stone.includes(id) && !water.includes(id));
    return map;
  }

  // Keep the original draw pool and seed sequence for Random games.
  const randomGroups = 'a a r a ar s a escort b ar f n t w rb c rr v flank br'.split(' ');
  const themes = ['rush', 'hive', 'herd', 'silk', 'feint', 'bends', 'shell', 'grove'];
  const orders = {
    Balanced: 'a r ar escort s f n w theme t c b bends flank hive crossing silk r theme shell'.split(' '),
    Swarms: ['a', 'f', 'w', 'escort', 'f', 'ar'],
    Fast: ['r', 'ar', 'rr', 't', 'v', 'flank'],
    Heavy: ['s', 'n', 'c', 'ss', 'b', 'br'],
  };
  function build(s) {
    const map = layout(s);
    map.custom = s;
    if (Garden.active(s).length) map.name = Garden.name(s);
    const mode = game.difficultyNamed(s.difficulty);
    const pick = picker(s.seed ^ 0x9e3779b9);
    const order = orders[s.composition];
    const interval = { 'Every 5': 5, 'Every 10': 10, 'Final only': s.waves }[s.boss];
    let encounters = 0;
    map.waves = Array.from({ length: s.waves }, (_, i) => {
      const boss = interval && (i + 1) % interval === 0 ? enemy.customBoss(s.seed, encounters++) : null;
      let group = order ? order[i % order.length] : pick(randomGroups.slice(0, i + 4));
      // Revisit the same pairing ten waves later, then rotate for longer games.
      if (group === 'theme') group = themes[(s.seed + Math.floor(i / 20)) % themes.length];
      if (group === 'crossing') group = s.entrances > 1 ? 'pincer' : 'grove';
      // Follow campaign growth through wave 20. After that keep pack sizes and
      // payouts bounded, raising health as the player adds fully upgraded towers.
      const level = Math.min(i, 19);
      const extra = i - level;
      const health = baseHealth(level) * (1 + extra / 12 + (extra / 100) ** 2);
      const budget = Math.round(((26 + 2 * level) * s.income) / 100);
      const packs = boss ? bossPacks(boss) : groups[group](level);
      return expandWave(
        map,
        i,
        mode,
        packs,
        budget,
        health,
        s.resistances === 'On' ? 3 : -1,
        boss ? 'Wave ' + (i + 1) + ' · ' + boss.name + ' · Level ' + boss.bossLevel : undefined,
        boss
      );
    });
    return map;
  }

  // The setup screen edits a draft. Closing it must leave the running game intact.
  class Setup {
    constructor(current = defaults()) {
      this.settings = Object.assign({}, current, { towers: current.towers.slice() });
      this.preview = layout(this.settings);
    }
    preset(name) {
      this.presetName = name;
      const next = Object.assign(defaults(this.settings.seed), presets[name]);
      if (name) for (const [key] of Garden.options) next[key] = this.settings[key];
      this.settings = next;
      this.preview = layout(this.settings);
    }
    mode(name) {
      for (const [key, label] of Garden.rules) {
        const on = name === label || name === 'Wild Garden';
        this.settings[key] = on ? 'On' : 'Off';
      }
    }
    set(key, value) {
      if (this.settings[key] === value) return;
      if (key !== 'seed' && !Garden.options.some((row) => row[0] === key)) this.presetName = undefined;
      this.settings[key] = value;
      if (['obstacles', 'entrances', 'terrain', 'seed'].includes(key)) this.preview = layout(this.settings);
    }
    toggle(id) {
      const list = this.settings.towers;
      if (list.includes(id)) {
        if (list.length === 1) return;
        list.splice(list.indexOf(id), 1);
      } else list.push(id);
      this.presetName = undefined;
      list.sort((a, b) => a - b);
    }
    reroll() {
      let seed = randomSeed();
      // Even an empty single-entrance clearing should visibly change.
      if (nests[seed % nests.length] === this.preview.gate) seed++;
      this.set('seed', seed);
    }
    get summary() {
      const s = this.settings;
      return [
        [s.difficulty, s.waves + ' waves', game.countLabel(s.towers.length, 'tower type')],
        [s.gold + ' gold', game.lives(s.health), s.composition],
      ];
    }
    build() {
      return build(Object.assign({}, this.settings, { towers: this.settings.towers.slice() }));
    }
  }

  // Accept only known choices when resuming a new run across an update.
  function restore(s) {
    if (s) {
      s = Object.assign({}, Garden.defaults, s);
      if (['Every 2', 'Every 3', 'Every 5'].includes(s.mutations)) s.mutations = 'On';
    }
    if (
      !Number.isSafeInteger(s?.seed) ||
      s.seed < 0 ||
      !basic.concat(advanced, Garden.options).every(([key, , values]) => values.includes(s[key])) ||
      !Array.isArray(s.towers) ||
      !s.towers.length ||
      new Set(s.towers).size !== s.towers.length ||
      !s.towers.every((id) => allTowers.includes(id))
    )
      return null;
    return build(s);
  }

  return { basic, advanced, presets, label, Setup, restore };
})(typeof module !== 'undefined' ? require('./game.js') : Thornkeep);
if (typeof module !== 'undefined') module.exports = Custom;
