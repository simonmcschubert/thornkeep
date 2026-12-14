// Optional campaign and custom rules. The two independent draws repeat on a restart.
const Garden = ((data, Effects, Spirits) => {
  const { cell, x, y, width, height, neighbors, towers } = data;
  const rules = [
    ['mutations', 'Mutations', ['Off', 'On']],
    ['ecosystem', 'Living Ecosystem', ['Off', 'On']],
  ];
  const options = rules.concat([['selection', 'Mutation picks', ['Choose', 'Random']]]);
  const modes = ['Classic', 'Mutations', 'Living Ecosystem', 'Wild Garden'];
  const defaults = { mutations: 'Off', ecosystem: 'Off', selection: 'Choose' };
  const active = (s) => rules.filter(([key]) => s[key] === 'On').map((r) => r[1]);
  function name(s) {
    const list = active(s);
    return list.length === 2 ? 'Wild Garden' : list[0] || 'Classic';
  }
  const descriptions = {
    mutations: 'Choose three mutations in the first few waves. Later you can keep all three or swap one.',
    ecosystem: 'Magic spreads from a spirit’s home. Every fifth wave two spirits compete for ground.',
  };
  const cards = [
    [
      'moon',
      60,
      'The Moon Blinks',
      'Once per wave, when the first enemy gets halfway to the base, all enemies move back up to 2 tiles.',
      'turned back',
      'No enemy reached halfway',
    ],
    [
      'ghost',
      61,
      'The Afterlife',
      'Every 10th kill sends a ghost back along the path. It hits each enemy once for 65% of a mite’s health.',
      'summoned',
      'No ghost this wave',
    ],
    [
      'ring',
      62,
      'Fairy Rings',
      'Build towers on all four sides of an empty tile. Enemies within 2.5 tiles lose their resistances for 2s.',
      'cursed',
      'No enemy reached a ring',
    ],
    [
      'blood',
      63,
      'Blood Sacrifice',
      'Every fifth kill spreads the defeated enemy’s active effects to all other enemies.',
      'affected',
      'No effects to pass on',
    ],
    [
      'mirror',
      64,
      'The Other Side',
      'Each tower gets a copy on the opposite side of the map with 35% of its power.',
      'triggered',
      'No copy found a target',
    ],
    [
      'fire',
      65,
      'Scorched Earth',
      'The first enemy at each bend burns for 3s. Its trail lasts 2s and deals 12% of a mite’s health per second.',
      'ignited',
      'No enemy reached a bend',
    ],
    [
      'thorn',
      66,
      'Briar Teeth',
      'After the first hit, an enemy bleeds for 4s. Each tile it moves costs it 4.5% of a mite’s health.',
      'bleeding',
      'No hits',
    ],
    [
      'storm',
      67,
      'Thunderstorm',
      'Every 3s, two enemies gain a 5s charge. When two charged enemies get within 2 tiles, each loses 45% of a mite’s health.',
      'charged',
      'No enemies charged',
    ],
    [
      'wake',
      68,
      'Last Wishes',
      'Every third enemy takes 25% more damage for 12s. If it dies during that time, its effects pass to the nearest enemy.',
      'marked',
      'Fewer than three enemies',
    ],
  ].map(([id, icon, title, info, unit, idle]) => ({ id, icon, title, info, unit, idle }));

  const suppliesEffect = (id) => id === 4 || id === 5 || id === 6;

  function random(seed) {
    // Mix neighboring clearing seeds before the first small draw.
    seed = Math.imul(seed ^ (seed >>> 16), 0x7feb352d);
    seed = Math.imul(seed ^ (seed >>> 15), 0x846ca68b);
    return (n) => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return Math.floor((seed * n) / 0x100000000);
    };
  }
  function record() {
    return { count: 0, damage: 0, kills: 0, assisted: 0, chill: 0, targets: 0, pulse: -Infinity };
  }
  const live = (e) => !e.decoy && e.life > 0;
  const near = (a, b, radius) => Math.hypot(a.x - b.x, a.y - b.y) <= radius;
  class State {
    constructor(run, settings) {
      this.run = run;
      this.s = settings;
      this.picks = [];
      this.choices = [];
      this.recap = [];
      this.rings = [];
      this.tally = { ghost: 0, blood: 0 };
      this.spirits = this.s.ecosystem === 'On' ? new Spirits.Visits() : null;
      this.draft();
    }
    get swapping() {
      return this.picks.length === 3 && !!this.choices.length;
    }
    get offers() {
      return this.pending ? this.picks : this.choices;
    }
    get heading() {
      return this.pending ? 'Replace a mutation' : this.swapping ? 'Keep or swap' : 'Choose a mutation';
    }
    get hint() {
      return this.pending
        ? 'Which mutation should ' + this.pending.title + ' replace?'
        : this.swapping
          ? 'Choose a new mutation or keep all three.'
          : 'Pick ' + (this.picks.length + 1) + ' of 3   ·   Press 1, 2 or 3';
    }
    context(card) {
      const plants = [...this.run.plants.values()];
      if (card.id === 'mirror') {
        const types = [...new Set(plants.map((t) => towers[t.type].name))];
        return types.length ? 'Copies ' + types.join(', ') : 'Copies don’t block enemy paths';
      }
      if (card.id === 'ring') return 'Any four towers work, including Buds';
      if (card.id === 'blood') {
        const sources = this.run.forms.filter(suppliesEffect).map((id) =>
          id === 4 ? 'Bramble (Snare)' : towers[id].name
        );
        return (
          'Passes effects from ' + [...sources, 'mutations', ...(this.spirits ? ['spirits'] : [])].join(', ')
        );
      }
      if (card.id === 'fire') return 'Use towers to add bends to the path';
      return 'Works with every tower';
    }
    draft() {
      this.lastPick = null;
      if (this.s.mutations !== 'On') return;
      const wave = this.run.waveIndex + 1;
      const interval = this.run.map.waves.length === 5 ? 1 : 3;
      const full = 1 + 2 * interval;
      if (wave <= full ? (wave - 1) % interval : (wave - full) % 5) return;
      const draw = random(this.s.seed ^ Math.imul(wave, 0x85ebca6b));
      const pool = cards.filter(
        (c) =>
          !this.picks.includes(c) &&
          (c.id !== 'ring' || this.s.resistances === 'On') &&
          (c.id !== 'blood' ||
            this.picks.some((p) => ['ring', 'thorn', 'fire', 'wake', 'storm'].includes(p.id)) ||
            this.run.forms.some(suppliesEffect))
      );
      // At least one choice needs neither a specific plant nor a particular layout.
      const ready = pool.filter((c) => !['blood', 'mirror', 'ring', 'fire'].includes(c.id));
      const first = ready[draw(ready.length)];
      pool.splice(pool.indexOf(first), 1);
      const second = pool.splice(draw(pool.length), 1)[0];
      this.choices = [second, pool[draw(pool.length)]];
      this.choices.splice(draw(3), 0, first);
      if (this.s.selection === 'Random' && !this.swapping) this.choose(this.choices[draw(3)].id);
    }
    choose(id) {
      if (!this.choices.length) return false;
      if (this.swapping && id === 'keep') this.lastPick = null;
      else {
        const card = this.offers.find((c) => c.id === id);
        if (!card) return false;
        if (this.swapping && !this.pending) {
          this.pending = card;
          return true;
        }
        this.lastPick = this.pending || card;
        if (this.pending) this.picks[this.picks.indexOf(card)] = this.pending;
        else this.picks.push(card);
      }
      this.choices = [];
      this.pending = null;
      this.layout();
      return true;
    }
    get notes() {
      const rows = this.picks.map((card) => ({ sprite: card.icon, title: card.title, info: card.info }));
      if (this.spirits) {
        for (const note of Spirits.list) {
          const active = this.spirits.visitors.find((s) => s.kind === note.kind);
          rows.push(active ? Object.assign({}, note, { title: note.title + ' · ' + active.phase }) : note);
        }
      }
      return rows;
    }
    layout() {
      this.rings = this.picks.some((c) => c.id === 'ring')
        ? this.run.map.build
            .filter((id) => !this.run.plants.has(id) && neighbors[id].every((n) => this.run.plants.has(n)))
            .map((id) => ({ x: x(id), y: y(id) }))
        : [];
    }
    resetWave() {
      this.fx = new Effects.State(this.run);
      this.scores = {};
      for (const card of this.picks) this.scores[card.id] = record();
      this.ghosts = [];
      this.mirrors = new Map();
      this.burned = new Set();
      this.blinked = false;
      this.nextStorm = 1.5;
      const first = this.run.wave.wave[0];
      this.power = (first.baseHp || first.hp) / data.species[first.key].hp;
      const seed = this.s.seed ^ Math.imul(this.run.waveIndex + 1, 0x9e3779b9);
      this.draw = random(seed);
      this.spirits?.start(random(seed ^ 0x51e9c1), this.run);
      for (const t of this.run.plants.values()) this.reflect(t);
    }
    trigger(id, n = 1) {
      if (!n) return;
      const score = this.scores[id];
      score.count += n;
      score.pulse = this.run.elapsed;
    }
    reflect(t) {
      if (!this.scores.mirror) return;
      const id = cell(width - 1 - t.x, height - 1 - t.y);
      const old = this.mirrors.get(id);
      const copy = Object.assign({}, t, {
        id,
        x: x(id),
        y: y(id),
        mirror: true,
        record: this.scores.mirror,
        cd: old?.cd || 0,
        charge: old?.charge || 0,
        lock: old?.lock,
        flash: -Infinity,
      });
      for (const key of ['damage', 'burst', 'dot', 'slow', 'snare', 'pollen', 'linger']) if (copy[key]) copy[key] *= 0.35;
      this.mirrors.set(id, copy);
    }
    flash(t) {
      if (this.run.elapsed - t.flash < 0.18) return;
      t.flash = this.run.elapsed;
      this.trigger('mirror');
    }
    spawn(e) {
      if (this.scores.wake && this.run.spawned % 3 === 0) {
        this.fx.apply(e, 'haunted', { duration: 12 });
        this.fx.apply(e, 'marked', { duration: 12, bonus: 0.25 });
        this.trigger('wake');
      }
    }
    hit(e) {
      if (!this.scores.thorn || e.pricked || e.life <= 0) return;
      e.pricked = true;
      this.fx.apply(e, 'bleeding', { duration: 4, damage: this.power * 0.045, record: this.scores.thorn });
      this.trigger('thorn');
    }
    turn(e, id) {
      if (!this.scores.fire || this.burned.has(id)) return;
      this.burned.add(id);
      this.fx.apply(e, 'burning', {
        duration: 3,
        trail: 2,
        damage: this.power * 0.12,
        record: this.scores.fire,
      });
      this.trigger('fire');
    }
    moved(e, advance) {
      this.fx.moved(e, advance);
      if (e.life <= 0) return;
      if (this.scores.moon && !this.blinked && e.traveled >= e.left) {
        this.blinked = true;
        for (const other of this.run.enemies)
          if (live(other) && this.fx.apply(other, 'frightened')) this.trigger('moon');
      }
      if (this.rings.some((ring) => near(ring, e, 2.5))) {
        if (!e.inRing) this.trigger('ring');
        e.inRing = true;
        this.fx.apply(e, 'cursed', { duration: 2 });
      }
    }
    death(e) {
      this.spirits?.death(e, this.run.elapsed);
      if (this.scores.ghost && ++this.tally.ghost % 10 === 0) {
        this.ghosts.push({ x: e.x, y: e.y, sprite: e.sprite, path: e.path, at: e.walked, hit: new Set() });
        this.trigger('ghost');
      }
      if (this.scores.blood && ++this.tally.blood % 5 === 0) {
        for (const other of this.run.enemies)
          if (live(other) && this.fx.copy(e, other)) this.trigger('blood');
      }
      this.fx.death(e);
    }
    tick(dt) {
      const r = this.run;
      if (this.scores.storm && r.elapsed >= this.nextStorm) {
        const targets = r.enemies.filter(live);
        if (targets.length >= 2) {
          for (let i = 0; i < 2; i++) {
            const e = targets.splice(this.draw(targets.length), 1)[0];
            this.fx.apply(e, 'charged', {
              duration: 5,
              damage: this.power * 0.45,
              radius: 2,
              record: this.scores.storm,
            });
          }
          this.trigger('storm', 2);
          this.nextStorm = r.elapsed + 3;
        }
      }
      for (const ghost of this.ghosts) {
        ghost.at -= 3 * dt;
        if (ghost.at < 0) continue;
        const i = Math.floor(ghost.at),
          a = ghost.path[i],
          b = ghost.path[i + 1];
        ghost.x = x(a) + (x(b) - x(a)) * (ghost.at - i);
        ghost.y = y(a) + (y(b) - y(a)) * (ghost.at - i);
        for (const e of r.enemies) {
          if (!live(e) || ghost.hit.has(e) || !near(ghost, e, 0.8)) continue;
          ghost.hit.add(e);
          r.strike(e, this.power * 0.65, 0, this.scores.ghost);
        }
      }
      this.ghosts = this.ghosts.filter((ghost) => ghost.at >= 0);
      this.spirits?.tick(this);
      this.fx.tick(dt);
    }
    finish() {
      this.recap = this.picks.map((card) => {
        const s = this.scores[card.id];
        const idle = card.id === 'ring' && !this.rings.length ? 'No ring built' : card.idle;
        return {
          title: card.title,
          info:
            (s.count ? s.count + ' ' + card.unit : idle) +
            (s.damage ? ' · ' + Math.round(s.damage) + ' damage' : ''),
        };
      });
      if (this.spirits) {
        for (const enemy of this.run.enemies) this.fx.enter(enemy, undefined);
        this.recap.push(...this.spirits.finish());
      }
    }
  }
  return { State, active, name, defaults, options, modes, rules, descriptions, cards, Spirits };
})(
  typeof module !== 'undefined' ? require('./campaign.js') : Campaign,
  typeof module !== 'undefined' ? require('./effects.js') : Effects,
  typeof module !== 'undefined' ? require('./spirits.js') : Spirits
);
if (typeof module !== 'undefined') module.exports = Garden;
