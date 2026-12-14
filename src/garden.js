// Optional custom-game rules. Only a Run owns a garden. The map can be replayed unchanged.
const Garden = ((data) => {
  const { stats, surrounding, edgeTile, x, y } = data;
  const rules = [
    ['mutations', 'Mutations', ['Off', 'Every 2', 'Every 3', 'Every 5']],
    ['crossbreeding', 'Crossbreeding', ['Off', 'On']],
    ['ecosystem', 'Living Ecosystem', ['Off', 'On']],
    ['carriers', 'Enemy Carriers', ['Off', 'On']],
  ];
  const options = rules.concat([['selection', 'Mutation picks', ['Choose', 'Random']]]);
  const modes = ['Classic', ...rules.map((r) => r[1]), 'Wild Garden'];
  const defaults = {
    mutations: 'Off',
    crossbreeding: 'Off',
    ecosystem: 'Off',
    carriers: 'Off',
    selection: 'Choose',
  };
  const active = (s) => rules.filter(([key]) => s[key] !== 'Off').map((r) => r[1]);
  function name(s) {
    const list = active(s);
    return list.length === 4 ? 'Wild Garden' : list.length > 1 ? 'Mixed Garden' : list[0] || 'Classic';
  }
  const descriptions = {
    mutations:
      'Change the rules for the rest of the run. Pick one of three mutations or let the garden choose.',
    crossbreeding: 'At level 3, pick one free graft from up to three partners. Pollen passes its trait to seedlings.',
    ecosystem:
      'The first death on a tile grows a seedling. Water grows twins. Deaths beside rocks scatter shards.',
    carriers: 'The first three enemies per entrance carry seeds, nectar and frost.',
  };
  // Each pair works in both directions. The original plant keeps its targeting and upgrades.
  const pairs = [
    [1, 4],
    [1, 5],
    [1, 9],
    [2, 6],
    [2, 8],
    [2, 12],
    [3, 6],
    [3, 7],
    [3, 11],
    [4, 5],
    [4, 8],
    [5, 7],
    [6, 10],
    [7, 11],
    [8, 11],
    [9, 10],
    [9, 12],
    [10, 12],
  ];
  const traits = [
    '',
    'A killing attack earns a Guard shot at the next enemy.',
    'Also fire a Focus ray that charges on one target.',
    'Also launch delayed blasts at dense groups.',
    'Also fire a piercing Beam through the leader.',
    'Direct hits poison enemies for four seconds.',
    'Hits chill enemies for 2.5 seconds.',
    'Nearby deaths start chains of petal bursts.',
    'Speed up adjacent towers by 30%.',
    'Deal 50% extra damage to enemies at half health or less.',
    'Also fire chain lightning at the leader.',
    'Also swallow a nearby mite or runner, then digest it.',
    'Deal 10% extra damage per tile of distance.',
  ];
  const cards = [
    ['trail', 'Seed Trail', 'Poisoned enemies plant seedlings at every bend.', 5],
    ['crystal', 'Crystal Skin', 'Beams hitting chilled enemies split into a second ray.', 4],
    ['spring', 'Spring Fever', 'Every third kill grows a seedling.'],
    ['turn', 'Briar Bends', 'Each turn costs enemies 6% of their maximum health.'],
    ['spores', 'Spore Cloud', 'Fallen enemies spread poison to nearby survivors.'],
    ['ice', 'First Snow', 'Every third enemy arrives chilled for 6 seconds.'],
    ['shatter', 'Ice Flowers', 'Chilled enemies burst when they die, damaging nearby enemies.'],
    ['roots', 'Tangled Roots', 'Gain 10% attack speed per neighboring plant.'],
    ['pulse', 'Afterglow', 'Each death advances nearby plants’ next attack by half a second.'],
    ['gold', 'Golden Pollen', 'Every fifth kill pays 3 extra gold.'],
    ['thorns', 'Thorn Rain', 'Every fourth kill showers the area with sharp petals.'],
    ['sap', 'Second Spring', 'Every fifth kill restores 1 nest health.'],
  ].map(([id, title, info, form]) => ({ id, title, info, form }));
  const near = (a, b, r) => Math.hypot(a.x - b.x, a.y - b.y) <= r;
  const roles = ['Seeds', 'Nectar', 'Frost'];
  class State {
    constructor(run) {
      this.run = run;
      this.s = run.custom;
      this.levels = {};
      this.choices = [];
      this.lastPick = null;
      this.resetWave();
    }
    resetWave() {
      this.kills = 0;
      this.sprouts = [];
      this.planted = new Set();
      this.counts = this.run.paths.map(() => 0);
    }
    // A separate deterministic draw for each draft. Rerolling terrain or inspecting
    // a forecast never consumes the random numbers used here.
    draft() {
      const interval = Number(this.s.mutations.slice(-1));
      this.lastPick = null;
      if (!interval || (this.run.waveIndex + 1) % interval) return;
      let seed = (this.s.seed ^ Math.imul(this.run.waveIndex, 0x85ebca6b)) >>> 0;
      const draw = (n) => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return Math.floor((seed * n) / 0x100000000);
      };
      const pool = cards.filter((c) => !this.levels[c.id] && (!c.form || this.run.forms.includes(c.form)));
      // In long games, fill the remaining slots with repeatable bonuses.
      for (const id of ['roots', 'gold', 'sap']) {
        if (pool.length >= 3) break;
        if (this.levels[id]) pool.push(cards.find((c) => c.id === id));
      }
      while (this.choices.length < 3) this.choices.push(pool.splice(draw(pool.length), 1)[0]);
      if (this.s.selection === 'Random') this.choose(this.choices[draw(3)].id);
    }
    choose(id) {
      const card = this.choices.find((c) => c.id === id);
      if (!card) return false;
      this.levels[id] = (this.levels[id] || 0) + 1;
      this.lastPick = card;
      this.choices = [];
      return true;
    }
    get notes() {
      const notes = rules
        .filter(([key]) => this.s[key] !== 'Off')
        .map(([key, title]) => ({
          title,
          info:
            key === 'mutations'
              ? this.s.mutations + ' waves · ' + this.s.selection + ' · Picks last for this run.'
              : key === 'carriers'
                ? 'Seeds plant at bends. Nectar speeds nearby attacks by 60%. Frost chills nearby enemies on death.'
                : descriptions[key],
        }));

      for (const c of cards)
        if (this.levels[c.id])
          notes.push({
            title: c.title + (this.levels[c.id] > 1 ? ' ×' + this.levels[c.id] : ''),
            info: c.info,
          });
      return notes;
    }
    partners(t) {
      if (this.s.crossbreeding !== 'On' || t.graft || t.level < 2) return [];
      return this.run.forms.filter(
        (id) => id !== t.type && pairs.some((p) => p.includes(id) && p.includes(t.type))
      );
    }
    spawn(e) {
      if (this.s.carriers === 'On') e.role = roles[this.counts[e.door]++];
      if (this.levels.ice && this.run.spawned % 3 === 0) this.chill(e, 6);
    }
    haste(t) {
      let extra = 0;
      if (this.levels.roots)
        for (const id of surrounding[t.id]) if (this.run.plants.has(id)) extra += 0.1 * this.levels.roots;
      if (
        this.s.carriers === 'On' &&
        this.run.enemies.some((e) => e.role === 'Nectar' && e.life > 0 && near(e, t, 2.5))
      )
        extra += 0.6;
      return extra;
    }
    chill(e, duration, record) {
      const slow = 0.45 * (1 - (e.resist[6] || 0));
      if (slow >= e.slow) e.slowRecord = record;
      e.slow = Math.max(e.slow, slow);
      e.slowTime = Math.max(e.slowTime, duration);
    }
    poison(e, damage, record) {
      if (!e.poisonTime || damage >= e.venom) e.poisonRecord = record;
      e.venom = Math.max(e.poisonTime > 0 ? e.venom : 0, damage);
      e.poisonTime = Math.max(4, e.poisonTime);
    }
    hit(t, e) {
      if (t.graft === 5) this.poison(e, stats(5, t.level - 2).dot, t.record);
      if (t.graft === 6) this.chill(e, 2.5, t.record);
      e.pollen = t.graft || t.pollen;
    }
    // Seedlings sit alongside the path and never occupy a building square.
    // One planting per cell bounds even a long chain of deaths and turns.
    plant(id, e, carrier = false) {
      if (id !== edgeTile(id) || this.planted.has(id)) return;
      this.planted.add(id);
      const twins = this.s.ecosystem === 'On' && surrounding[id].some((n) => this.run.map.water.includes(n));
      const type = e.pollen || 0;
      for (let i = 0; i < (twins ? 2 : 1); i++) {
        const p = Object.assign(
          {
            id,
            type,
            level: 0,
            x: x(id) + (i ? -0.32 : 0.32),
            y: y(id) - 0.3,
            cd: 0,
            charge: 0,
            host: carrier ? e : null,
          },
          stats(type)
        );
        this.sprouts.push(p);
        this.run.emit('grow', p);
      }
    }
    turn(e, id) {
      if (e.role === 'Seeds' || (this.levels.trail && e.poisonTime > 0)) this.plant(id, e, true);
      if (this.levels.turn) this.run.strike(e, e.hp * 0.06, 0);
    }
    death(e) {
      const r = this.run,
        l = this.levels;
      this.kills++;
      const id = e.path[Math.round(e.walked)];
      const ground = this.s.ecosystem === 'On' && id === edgeTile(id);
      if (ground) this.plant(id, e);
      if (l.spring && this.kills % 3 === 0) {
        const free = [id, ...surrounding[id]].find(
          (n) => r.map.build.includes(n) && !this.planted.has(n) && !r.plants.has(n)
        );
        if (free !== undefined) this.plant(free, e);
      }
      if (this.kills % 5 === 0) {
        r.gold += 3 * (l.gold || 0);
        r.hp = Math.min(r.maxHp, r.hp + (l.sap || 0));
      }
      if (l.pulse) for (const t of r.plants.values()) if (near(e, t, 3)) t.cd = Math.max(0, t.cd - 0.5);
      if (l.spores || e.role === 'Frost') {
        if (l.spores) r.emit('venom', e);
        if (e.role === 'Frost') r.emit('frost', e, null, 2);
        for (const other of r.enemies)
          if (other.life > 0 && near(e, other, 2)) {
            if (l.spores) this.poison(other, Math.ceil(e.hp * 0.04));
            if (e.role === 'Frost') this.chill(other, 3);
          }
      }
      const shards = ground && surrounding[id].some((n) => r.map.stone.includes(n));
      const hits =
        Number(shards) + Number(!!l.shatter && e.slowTime > 0) + Number(!!l.thorns && this.kills % 4 === 0);
      if (hits) r.blast(e, { type: 0, blast: 1.75, damage: e.hp * 0.35 * hits });
    }
  }
  return { State, active, name, defaults, options, modes, rules, descriptions, pairs, traits, cards, roles };
})(typeof module !== 'undefined' ? require('./campaign.js') : Campaign);
if (typeof module !== 'undefined') module.exports = Garden;
