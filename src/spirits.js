// The same arrival times drive combat and the changing landscape. Competing
// spirits keep the ground they reach first. A tie goes to the earlier visitor.
const Spirits = (({ x, y, width, height }) => {
  const list = [
    [
      'Grave Robber',
      'Every 5s, steals effects on dry ground. The weakest there from each entrance explodes if killed there within 4s.',
    ],
    [
      'Dream Bat',
      'In moonlight, towers fire 40% slower for 3s, then 40% faster for 4s. At dawn enemies retreat up to two tiles, once each.',
    ],
    [
      'Hungry Mushroom',
      'Fungal ground poisons visitors for up to 3s. Every three kills there release fresh spores.',
    ],
    [
      'Moon Weaver',
      'On silk, hits echo to the nearest other enemy on silk. Echoes alternate between 30% and 60% damage every 3s.',
    ],
  ].map(([title, info], kind) => ({ kind, title, info, sprite: 56 + kind }));

  function home(run, kind, draw, lead) {
    // Look for scenery near the first pack, or farther down the trail for a
    // guest. A bare custom map can always use a bank outside the building grid.
    const path = run.paths[draw(run.paths.length)];
    const offset = (run.waveIndex + 1) % 5 === 0 ? 2 : (kind < 2 ? 8 : 4) + draw(4);
    const aim = path[lead ? Math.floor(path.length * 0.5) : Math.min(path.length - 2, offset)];
    let best = Infinity, place;
    const ports = run.map.entrances.concat(run.map.gate);
    function consider(u, v, penalty) {
      if (ports.some((id) => Math.hypot(u - x(id), v - y(id)) < 1.8)) return;
      // Seven tiles leaves the guest unclaimed ground even with its 4s delay.
      if (lead && Math.hypot(u - lead.x, v - lead.y) < 7) return;
      const score = Math.hypot(u - x(aim), v - y(aim)) + penalty;
      if (score < best) {
        best = score;
        place = { x: u, y: v };
      }
    }
    for (const id of run.map.stone) consider(x(id), y(id), kind === 2 ? 0.8 : 0);
    for (const id of run.map.water) consider(x(id), y(id), kind === 2 ? 0 : 0.8);
    for (const u of [-1.6, width + 0.6])
      for (let v = 0; v < height; v++) consider(u, v, 1);
    return place;
  }

  class Territory {
    constructor(kind, origin, arrived) {
      this.kind = kind;
      this.home = origin;
      this.arrived = arrived;
      // Extend the lattice through the margins and the off-board paths.
      // Ripples in travel time give each front fingers and sheltered pockets.
      this.times = [];
      const phase = kind * 2 + origin.x;
      for (let v = -4; v <= height + 3; v++) {
        for (let u = -4; u <= width + 3; u++) {
          const d = Math.hypot(u - origin.x, v - origin.y);
          const ripple = Math.sin(u * 1.4 + v * 0.7 + phase) + Math.cos(v * 1.61 - u * 0.53);
          const delay = 0.48 * d + 0.8 * Math.max(0, d - 3) + Math.min(1, d / 6) * ripple * 0.68;
          this.times.push(arrived + delay * (arrived ? 0.78 : 1));
        }
      }
    }
    when(u, v) {
      const col = Math.floor(u), row = Math.floor(v);
      const stride = width + 8, i = (row + 4) * stride + col + 4;
      const a = u - col, b = v - row, t = this.times;
      return (t[i] * (1 - a) + t[i + 1] * a) * (1 - b) +
        (t[i + stride] * (1 - a) + t[i + stride + 1] * a) * b;
    }
  }

  class Spirit {
    constructor(kind, origin, arrived) {
      Object.assign(this, list[kind]);
      this.home = origin;
      this.land = new Territory(kind, origin, arrived);
      this.arrived = arrived;
      this.starts = arrived + 1.5;
      this.warning = true;
      this.next = this.starts;
      this.record = { damage: 0, kills: 0, chill: 0 };
      this.affected = new Set();
      this.food = 0;
      this.dusted = new Set();
    }
    get phase() {
      if (this.warning) return 'Arriving';
      if (this.kind === 0) return this.loot ? 'Collecting' : 'Dry ground';
      if (this.kind === 1) return this.dawn ? 'Dawn +40%' : 'Night −40%';
      if (this.kind === 2) return this.food + '/3 kills';
      return this.tight ? 'Echo 60%' : 'Echo 30%';
    }
    harvest({ run, fx, power }, enemies) {
      if (run.elapsed < this.next || !enemies.length) return;
      if (!this.loot) {
        this.loot = new Map();
        for (const e of enemies) fx.steal(e, this.loot);
        this.next = run.elapsed + 1;
      } else {
        const weakest = new Map();
        for (const e of enemies) {
          const old = weakest.get(e.door);
          if (!old || e.life < old.life) weakest.set(e.door, e);
        }
        for (const e of weakest.values()) {
          for (const [id, effect] of this.loot) fx.apply(e, id, effect);
          fx.apply(e, 'volatile', { duration: 4, radius: 2, damage: power * 0.65, record: this.record });
          this.affected.add(e);
        }
        this.loot = null;
        this.next = run.elapsed + 4;
      }
    }
    dream({ run, fx }, enemies) {
      if (run.elapsed < this.next) return;
      this.dawn = !this.warning && !this.dawn;
      if (this.dawn) {
        for (const e of enemies)
          if (fx.apply(e, 'frightened', { record: this.record })) this.affected.add(e);
      }
      this.next = run.elapsed + (this.dawn ? 4 : 3);
    }
    bloom({ fx, power }, enemies) {
      if (this.food >= 3) {
        this.food %= 3;
        this.dusted.clear();
      }
      for (const e of enemies) {
        if (this.dusted.has(e)) continue;
        this.dusted.add(e);
        this.affected.add(e);
        fx.apply(e, 'poisoned', { duration: 3, damage: Math.min(power, e.hp) * 0.1, record: this.record });
      }
    }
    weave({ run, fx }, enemies) {
      if (run.elapsed >= this.next) {
        this.tight = !this.warning && !this.tight;
        this.next = run.elapsed + 3;
      }
      const fraction = this.tight ? 0.6 : 0.3;
      for (const e of enemies) {
        if (fx.get(e, 'soulbound')?.fraction === fraction) continue;
        this.affected.add(e);
        fx.apply(e, 'soulbound', { duration: 3.1, fraction, record: this.record });
      }
    }
    tick(garden, enemies) {
      if (garden.run.elapsed < this.starts) return;
      if (this.kind === 0) this.harvest(garden, enemies);
      if (this.kind === 1) this.dream(garden, enemies);
      if (this.kind === 2) this.bloom(garden, enemies);
      if (this.kind === 3) this.weave(garden, enemies);
      this.warning = false;
    }
    summary() {
      const damage = Math.round(this.record.damage);
      const verb = ['primed', 'retreated', 'poisoned', 'linked'][this.kind];
      const result = this.warning ? 'Wave ended during arrival' : this.affected.size + ' ' + verb;
      return { title: this.title, info: result + (damage ? ' · ' + damage + ' damage' : '') };
    }
  }

  class Visits {
    constructor() {
      this.time = 0;
      this.deck = [];
      this.visitors = [];
      this.traces = [];
    }
    start(draw, run) {
      if (!this.deck.length) {
        this.deck = list.map((s) => s.kind);
        for (let i = this.deck.length - 1; i > 0; i--) {
          const j = draw(i + 1);
          [this.deck[i], this.deck[j]] = [this.deck[j], this.deck[i]];
        }
        if (this.deck[0] === this.last) this.deck.push(this.deck.shift());
      }
      const kind = this.deck.shift();
      this.last = kind;
      const duet = (run.waveIndex + 1) % 5 === 0;
      // On a lone boss include the bat so there is always a useful spell.
      const other = run.wave.wave.length === 1 && kind !== 1
        ? 1
        : (kind + 1 + draw(list.length - 1)) % list.length;
      const origin = home(run, kind, draw);
      this.visitors = [new Spirit(kind, origin, 0)];
      this.guest = duet ? new Spirit(other, home(run, other, draw, origin), 4) : null;
      this.time = 0;
    }
    owner(point) {
      let winner, first = Infinity;
      for (const spirit of this.visitors) {
        const at = spirit.land.when(point.x, point.y);
        if (at <= this.time && at < first) {
          winner = spirit;
          first = at;
        }
      }
      if (winner && this.time >= winner.starts) return winner;
    }
    haste(t) {
      const spirit = this.owner(t);
      return spirit?.kind === 1 ? (spirit.dawn ? 0.4 : -0.4) : 0;
    }
    death(e, time) {
      const spirit = e.spirit;
      if (spirit?.kind === 2) {
        spirit.food++;
        spirit.bite = time;
      }
    }
    tick(garden) {
      this.time = garden.run.elapsed;
      if (this.time >= 6) this.traces.length = 0;
      if (this.guest && this.time >= this.guest.arrived) {
        this.visitors.push(this.guest);
        this.guest = null;
      }
      const enemies = garden.run.enemies.filter((e) => !e.decoy && e.life > 0);
      for (const e of enemies) garden.fx.enter(e, this.owner(e));
      for (const spirit of this.visitors) spirit.tick(garden, enemies.filter((e) => e.spirit === spirit));
    }
    finish() {
      const recap = this.visitors.map((s) => s.summary());
      this.traces = this.visitors.map((s) => s.land);
      this.ended = this.time;
      this.visitors = [];
      this.guest = null;
      this.time = 0;
      return recap;
    }
  }
  return { Visits, list };
})(typeof module !== 'undefined' ? require('./campaign.js') : Campaign);
if (typeof module !== 'undefined') module.exports = Spirits;
