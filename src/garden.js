// Optional campaign and custom rules. The two independent draws repeat on a restart.
const Garden = ((data, Effects, Spirits) => {
  const { cell, x, y, width, height, neighbors } = data;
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
    mutations: 'Choose three mutations in the first few waves. Each lasts for the rest of the run.',
    ecosystem: 'Magic spreads from a spirit’s home. Every fifth wave two spirits compete for ground.',
  };
  const mirrorPower = 0.2;
  const cards = [
    [
      'moon',
      60,
      'The Moon Blinks',
      'Best when towers cover the halfway point',
      'At the halfway point, each enemy walks back up to 4 tiles once.',
      'Build near the moon so your strongest towers can hit the same enemy on all three passes.',
      'No enemy reached halfway',
    ],
    [
      'ghost',
      61,
      'The Afterlife',
      'Best against large groups',
      'Every 2 kills, a ghost walks back along the path, hitting up to 2 enemies for 15% of their max health each.',
      'Get kills near your base so each ghost has a longer path through the group.',
      'No ghost this wave',
    ],
    [
      'ring',
      62,
      'Fairy Rings',
      'Best for narrow paths',
      'Within 2 tiles of a ring, enemies lose resistances and move 25% slower. This lasts 2s after they leave.',
      'Put towers on opposite sides of one empty path tile to form a ring. Even two Buds work.',
      'No enemy reached a ring',
    ],
    [
      'blood',
      63,
      'Blood Sacrifice',
      'Best against a steady stream of enemies',
      'Each kill makes towers attack 40% faster for 3s. Another kill restarts the timer.',
      'Get a kill every 3s to keep the boost going. Bramble has no cooldown to speed up.',
      'No kills',
    ],
    [
      'mirror',
      64,
      'The Other Side',
      'Best when paths cross both sides of the map',
      'Each tower gets a copy on the opposite side of the map at ' + mirrorPower * 100 + '% power. Copies leave the path open.',
      'Top left mirrors to bottom right. Hover before building to check that both towers can reach the path.',
      'No copy found a target',
    ],
    [
      'fire',
      65,
      'Scorched Earth',
      'Best for zigzag paths',
      'The first enemy at each bend leaves a trail of fire for 3s. Each tile burns all enemies on it for 2s.',
      'Add corners so the same group runs through fire again and again.',
      'No enemy reached a bend',
    ],
    [
      'thorn',
      66,
      'Briar Teeth',
      'Best against fast or tough enemies',
      'The first hit makes an enemy bleed for 4s. Each tile traveled costs 3.5% of its max health.',
      'Hit enemies early so they bleed over more tiles. Leaps and walking backwards count too.',
      'No enemy survived a hit',
    ],
    [
      'storm',
      67,
      'Thunderstorm',
      'Best against groups near your base',
      'Every 3s, lightning strikes the enemy closest to your base and jumps to one more within 2 tiles.',
      'Merge paths so lightning can finish off two enemies at once.',
      'No target during a storm',
    ],
    [
      'wake',
      68,
      'Last Wishes',
      'Best against bosses and tough enemies',
      'Every other enemy, starting with the first, takes 50% more damage for 30s. The mark jumps once on death.',
      'Pair with Venom or Frost. The nearest survivor inherits the mark and other effects like poison or slow.',
      'No marked enemies',
    ],
  ].map(([id, icon, title, best, info, tip, idle]) => ({ id, icon, title, best, info, tip, idle }));

  // Show the same wave-scaled amounts at the draft and during combat.
  function power(wave) {
    const first = wave.wave[0];
    return (first.baseHp || first.hp) / data.species[first.key].hp;
  }
  const fireDamage = (wave) => power(wave) * 0.04;
  const boltDamage = (wave) => Math.round(power(wave) * 0.11);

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
    return { count: 0, uptime: 0, tiles: 0, damage: 0, kills: 0, assisted: 0, chill: 0, targets: 0, pulse: -Infinity };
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
      this.ghostKills = 0;
      this.spirits = this.s.ecosystem === 'On' ? new Spirits.Visits() : null;
      this.draft();
    }
    get heading() {
      return this.choices.length ? 'Choose a mutation' : 'Your garden';
    }
    get hint() {
      return 'Pick ' + (this.picks.length + 1) + ' of 3   ·   Press 1, 2 or 3';
    }
    context(card) {
      const { wave, paths } = this.run;
      if (card.id === 'ring') {
        const rings = this.picks.includes(card) ? this.rings : this.ringsFor();
        return data.countLabel(rings.length, 'ring') + ' built · ' + card.tip;
      }
      if (card.id === 'fire') {
        const bends = new Set();
        for (const path of paths)
          for (let i = 1; i < path.length - 1; i++)
            if (path[i] - path[i - 1] !== path[i + 1] - path[i]) bends.add(path[i]);
        return Number(fireDamage(wave).toFixed(1)) + ' damage/s this wave · ' +
          data.countLabel(bends.size, 'bend') + ' on your paths. ' + card.tip;
      }
      if (card.id === 'storm') return boltDamage(wave) + ' damage per hit this wave · ' + card.tip;
      return card.tip;
    }
    draft() {
      this.lastPick = null;
      if (this.s.mutations !== 'On') return;
      const wave = this.run.waveIndex + 1;
      const pickWaves = this.run.map.waves.length === 5 ? [1, 2, 3] : [1, 4, 7];
      if (wave !== pickWaves[this.picks.length]) return;
      const draw = random(this.s.seed ^ Math.imul(wave, 0x85ebca6b));
      const pool = cards.filter((c) => !this.picks.includes(c));
      // At least one choice needs neither a specific plant nor a particular layout.
      const ready = pool.filter((c) => !['blood', 'mirror', 'ring', 'fire'].includes(c.id));
      const first = ready[draw(ready.length)];
      pool.splice(pool.indexOf(first), 1);
      const second = pool.splice(draw(pool.length), 1)[0];
      this.choices = [second, pool[draw(pool.length)]];
      this.choices.splice(draw(3), 0, first);
      if (this.s.selection === 'Random') this.choose(this.choices[draw(3)].id);
    }
    choose(id) {
      const card = this.choices.find((c) => c.id === id);
      if (!card) return false;
      this.lastPick = card;
      this.picks.push(card);
      this.choices = [];
      this.layout();
      return true;
    }
    get notes() {
      const rows = this.picks.map((card) => ({
        sprite: card.icon,
        title: card.title + (this.run.active ? ' · ' + this.summary(card) : ''),
        info: card.info,
        tip: this.context(card),
      }));
      if (this.spirits) {
        for (const note of Spirits.list) {
          const active = this.spirits.visitors.find((s) => s.kind === note.kind);
          rows.push(active ? Object.assign({}, note, { title: note.title + ' · ' + active.phase }) : note);
        }
      }
      return rows;
    }
    ringsFor(extra) {
      const occupied = (id) => id === extra || this.run.plants.has(id);
      return this.run.map.build
        .filter((id) => {
          const [right, up, left, down] = neighbors[id];
          return !occupied(id) && ((occupied(left) && occupied(right)) || (occupied(up) && occupied(down)));
        })
        .map((id) => ({ id, x: x(id), y: y(id), radius: 2 }));
    }
    layout() {
      this.rings = this.picks.some((c) => c.id === 'ring') ? this.ringsFor() : [];
    }
    resetWave() {
      this.fx = new Effects.State(this.run);
      this.scores = {};
      for (const card of this.picks) this.scores[card.id] = record();
      this.ghosts = [];
      this.mirrors = new Map();
      this.burned = new Set();
      this.frenzyUntil = 0;
      this.nextStorm = 1.5;
      this.power = power(this.run.wave);
      const seed = this.s.seed ^ Math.imul(this.run.waveIndex + 1, 0x9e3779b9);
      this.spirits?.start(random(seed ^ 0x51e9c1), this.run);
      for (const t of this.run.plants.values()) this.reflect(t);
    }
    trigger(id, n = 1) {
      if (!n) return;
      const score = this.scores[id];
      score.count += n;
      score.pulse = this.run.elapsed;
    }
    lit(card) {
      if (card.id === 'blood') return this.run.elapsed < this.frenzyUntil;
      return this.run.elapsed - this.scores[card.id].pulse < 0.6;
    }
    haste(t) {
      const frenzy = this.run.elapsed < this.frenzyUntil ? 0.4 : 0;
      return frenzy + (this.spirits?.haste(t) || 0);
    }
    opposite(id) {
      return cell(width - 1 - x(id), height - 1 - y(id));
    }
    reflect(t) {
      if (!this.scores.mirror) return;
      const id = this.opposite(t.id);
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
      for (const key of ['damage', 'burst', 'dot', 'slow', 'snare', 'pollen', 'linger'])
        if (copy[key]) copy[key] *= mirrorPower;
      if (copy.digest) copy.bite = mirrorPower;
      this.mirrors.set(id, copy);
    }
    flash(t) {
      if (this.run.elapsed - t.flash < 0.18) return;
      t.flash = this.run.elapsed;
      this.trigger('mirror');
    }
    spawn(e) {
      if (this.scores.wake && this.run.spawned % 2 === 1) {
        this.fx.apply(e, 'haunted', { duration: 30 });
        this.fx.apply(e, 'marked', { duration: 30, bonus: 0.5, record: this.scores.wake });
        this.trigger('wake');
      }
    }
    hit(e) {
      if (!this.scores.thorn || e.pricked || e.life <= 0) return;
      e.pricked = true;
      this.fx.apply(e, 'bleeding', {
        duration: 4, damage: 0.035, ofMaxHealth: true, record: this.scores.thorn,
      });
      this.trigger('thorn');
    }
    turn(e, id) {
      if (!this.scores.fire || this.burned.has(id)) return;
      this.burned.add(id);
      this.fx.apply(e, 'burning', {
        duration: 3,
        trail: 2,
        damage: fireDamage(this.run.wave),
        record: this.scores.fire,
      });
      this.trigger('fire');
    }
    moved(e, advance) {
      this.fx.moved(e, advance);
      if (e.life <= 0) return;
      if (this.scores.moon && !e.blinked && e.traveled >= e.left) {
        e.blinked = true;
        if (this.fx.apply(e, 'frightened', { tiles: 4, record: this.scores.moon })) this.trigger('moon');
      }
      if (this.rings.some((ring) => near(ring, e, ring.radius))) {
        if (!e.inRing) this.trigger('ring');
        e.inRing = true;
        this.fx.apply(e, 'cursed', { duration: 2, slow: 0.25, record: this.scores.ring });
      }
    }
    death(e) {
      this.spirits?.death(e, this.run.elapsed);
      if (this.scores.ghost && ++this.ghostKills % 2 === 0) {
        this.ghosts.push({ x: e.x, y: e.y, sprite: e.sprite, path: e.path, at: e.walked, hit: new Set() });
        this.trigger('ghost');
      }
      if (this.scores.blood) {
        this.frenzyUntil = this.run.elapsed + 3;
        this.trigger('blood');
      }
      this.fx.death(e);
    }
    tick(dt) {
      const r = this.run;
      if (this.scores.blood && r.elapsed < this.frenzyUntil) this.scores.blood.uptime += dt;
      if (this.scores.storm && r.elapsed >= this.nextStorm) {
        let leader;
        for (const e of r.enemies) if (live(e) && (!leader || e.left < leader.left)) leader = e;
        if (leader) {
          const other = this.fx.nearest(leader, null, 2);
          const damage = boltDamage(r.wave);
          r.emit('thunder', { x: leader.x, y: leader.y - 2 }, leader);
          if (other) r.emit('thunder', leader, other);
          r.strike(leader, damage, 0, this.scores.storm);
          if (other) r.strike(other, damage, 0, this.scores.storm);
          this.trigger('storm', other ? 2 : 1);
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
          r.strike(e, e.hp * 0.15, 0, this.scores.ghost);
          if (ghost.hit.size === 2) break;
        }
      }
      this.ghosts = this.ghosts.filter((ghost) => ghost.at >= 0 && ghost.hit.size < 2);
      this.spirits?.tick(this);
      this.fx.tick(dt);
    }
    summary(card) {
      const s = this.scores[card.id];
      if (!s.count) return card.id === 'ring' && !this.rings.length ? 'No ring built' : card.idle;
      const n = s.count;
      const damage = Math.round(s.damage) + ' damage';
      switch (card.id) {
        case 'moon': return n + ' turned back · ' + data.countLabel(Math.round(s.tiles), 'tile');
        case 'ghost': return data.countLabel(n, 'ghost') + ' · ' + damage;
        case 'ring': return n + ' cursed · ' + s.chill.toFixed(1) + 's delay';
        case 'blood': return data.countLabel(n, 'kill') + ' · ' + s.uptime.toFixed(1) + 's boosted';
        case 'mirror': return damage + ' · ' + data.countLabel(s.kills, 'kill');
        case 'fire': return data.countLabel(n, 'bend') + ' lit · ' + damage;
        case 'thorn': return n + ' wounded · ' + damage;
        case 'storm': return data.countLabel(n, 'strike') + ' · ' + damage;
        case 'wake': return n + ' marked · +' + damage;
      }
    }
    finish() {
      this.frenzyUntil = 0;
      this.recap = this.picks.map((card) => ({ title: card.title, info: this.summary(card) }));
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
