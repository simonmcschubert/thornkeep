// Mode IDs persist across saves and updates. Only this registry maps them to Garden rules.
const CampaignModes = ((campaign, garden) => {
  const { maps, difficulties, normal, towers } = campaign;
  const basic = { id: 'basic', name: 'Basic' };
  const modes = [
    basic,
    { id: 'mutation', name: 'Mutation', rule: 'mutations' },
    { id: 'living-map', name: 'Living Map', rule: 'ecosystem' },
  ];
  const byId = (id) => modes.find((mode) => mode.id === id);

  function rulesFor(id, mapId, forms) {
    const mode = byId(id);
    if (!mode) throw new Error('Unavailable campaign mode: ' + id);
    // Keep draws repeatable on retries. Never attach run settings to the shared map.
    const rules = Object.assign({}, garden.defaults, {
      seed: mapId + 1,
      resistances: 'On',
      gold: 50,
      health: 100,
      selling: 100,
      towers: towers.slice(1, forms + 1).map((tower) => tower.id),
    });
    if (mode.rule) rules[mode.rule] = 'On';
    return rules;
  }

  // The clients keep their original Basic storage formats. Each adapter loads
  // a row of scores and can persist either the row or just the changed map.
  class Progress {
    constructor(read, write) {
      this.read = read;
      this.write = write;
      this.rows = new Map();
    }
    scores(modeId, difficulty) {
      const key = modeId + '/' + difficulty.name;
      if (!this.rows.has(key)) {
        const row = this.read(modeId, difficulty);
        const scores = maps.map((_, i) => {
          const hp = Array.isArray(row) && row[i];
          return Number.isInteger(hp) && hp > 0 && hp <= 100 ? hp : 0;
        });
        this.rows.set(key, scores);
      }
      return this.rows.get(key);
    }
    unlocked(modeId, i) {
      return Number.isInteger(i) && !!maps[i] && (i === 0 || this.cleared(modeId, i - 1));
    }
    cleared(modeId, i) {
      return difficulties.some((d) => this.scores(modeId, d)[i] > 0);
    }
    record(run) {
      const { modeId, mapId, difficulty, hp } = run;
      if (!modeId || run.phase !== 'won') return;
      const row = this.scores(modeId, difficulty);
      if (hp <= row[mapId]) return;
      row[mapId] = hp;
      this.write(modeId, difficulty, row, mapId);
    }
  }

  const pageSize = 6;
  const pad = (n) => String(n).padStart(2, '0');
  const pages = [];
  for (let start = 0; start < maps.length; start += pageSize) {
    const end = Math.min(start + pageSize, maps.length);
    pages.push({ start, end, label: pad(start + 1) + '–' + pad(end) });
  }

  // A selection is a draft. Browsing locked maps or another mode never
  // changes an ongoing run, including where Restart and Next map will go.
  class Selection {
    constructor(progress, run) {
      this.progress = progress;
      this.difficulty = run?.difficulty || normal;
      this.selectMode(run?.modeId || basic.id);
      if (run?.modeId) this.mapId = run.mapId;
    }
    selectMode(id) {
      if (this.modeId === id || !byId(id)) return;
      this.modeId = id;
      this.mapId = maps.findIndex((_, i) => !this.progress.cleared(id, i));
      if (this.mapId < 0) this.mapId = maps.length - 1;
    }
    get description() {
      const mode = byId(this.modeId);
      return mode.rule ? garden.descriptions[mode.rule] : 'Survive 20 waves on any difficulty to unlock the next map.';
    }
    get page() {
      return pages[Math.floor(this.mapId / pageSize)];
    }
    get canStart() {
      return this.progress.unlocked(this.modeId, this.mapId);
    }
    get startLabel() {
      return this.canStart ? 'Start map' : 'Clear ' + maps[this.mapId - 1].name + ' to unlock';
    }
    get completed() {
      return maps.filter((_, i) => this.progress.cleared(this.modeId, i)).length;
    }
    status(i) {
      if (!this.progress.unlocked(this.modeId, i)) return 'Locked';
      const best = this.progress.scores(this.modeId, this.difficulty)[i];
      if (best) return 'Best ' + campaign.lives(best);
      return i === this.mapId ? 'Selected' : 'Open';
    }
    changeDifficulty(delta) {
      this.difficulty = difficulties[difficulties.indexOf(this.difficulty) + delta] || this.difficulty;
    }
    move(delta) {
      const next = this.mapId + delta;
      if (maps[next]) this.mapId = next;
    }
  }
  return { basic, modes, byId, rulesFor, Progress, pages, Selection };
})(
  typeof module !== 'undefined' ? require('./campaign.js') : Campaign,
  typeof module !== 'undefined' ? require('./garden.js') : Garden
);
if (typeof module !== 'undefined') module.exports = CampaignModes;
