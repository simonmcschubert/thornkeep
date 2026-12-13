// A run owns all mutable rules. Rendering observes it and consumes optional effects.
const Thornkeep = ((data) => {
  const { gate, towers, upgradeCosts, stats, neighbors, x, y, width, height } = data;
  const step = 1 / 30;
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const position = (id) => ({ x: x(id), y: y(id) });

  // Reverse flood fill gives every entrance the same shortest-path tree.
  // Choose one deterministic successor per square, so merged routes stay merged.
  function routes(map, plants, extra = -1, blocked = []) {
    const dist = new Int16Array(width * height).fill(-1);
    for (const id of map.open) if (id !== extra && !plants.has(id)) dist[id] = 0;
    const queue = [gate];
    dist[gate] = 1;
    for (let i = 0; i < queue.length; i++) {
      const at = queue[i];
      for (const to of neighbors[at])
        if (dist[to] === 0) {
          dist[to] = dist[at] + 1;
          queue.push(to);
        }
    }
    const result = [];
    for (const door of map.entrances) {
      if (dist[door] <= 0) {
        blocked.push(door);
        continue;
      }
      let at = door;
      const path = [at];
      while (at !== gate) {
        const choices = neighbors[at].filter((n) => dist[n] === dist[at] - 1);
        // Prefer a bend towards the middle over hugging the edge of the clearing.
        const vertical = x(at) >= 8 && y(at) > 3;
        at = choices.find((n) => (vertical ? n === at - width : n === at + 1)) ?? choices[0];
        path.push(at);
      }
      result.push(path);
    }
    return blocked.length ? null : result;
  }

  class Run {
    constructor(mapId = 0, emit = () => {}, difficulty = data.normal) {
      this.mapId = mapId;
      this.difficulty = difficulty;
      this.map = data.mapFor(mapId, difficulty);
      this.emit = emit;
      this.phase = 'plan';
      this.waveIndex = 0;
      this.gold = 50;
      this.hp = 100;
      this.history = [];
      this.plants = new Map();
      this.enemies = [];
      this.shells = [];
      this.refreshPaths();
    }
    get wave() {
      return this.map.waves[this.waveIndex];
    }
    get active() {
      return this.phase === 'fight' || this.phase === 'pause';
    }

    refreshPaths() {
      this.paths = routes(this.map, this.plants);
      const traversed = new Set([].concat(...this.paths));
      this.previews = new Map();
      this.blocked = new Map();
      for (const id of this.map.build) {
        if (this.plants.has(id)) continue;
        const closed = [];
        this.previews.set(id, traversed.has(id) ? routes(this.map, this.plants, id, closed) : this.paths);
        if (closed.length) this.blocked.set(id, closed);
      }
    }
    // Only the planning phase can be rewound. A new copy preserves sale order too.
    remember() {
      if (this.phase === 'plan')
        this.history.push({
          gold: this.gold,
          plants: new Map(Array.from(this.plants, ([id, t]) => [id, Object.assign({}, t)])),
        });
    }
    undo() {
      if (this.phase !== 'plan' || !this.history.length) return false;
      const snapshot = this.history.pop();
      this.gold = snapshot.gold;
      this.plants = snapshot.plants;
      this.refreshPaths();
      return true;
    }
    plant(id) {
      const cost = towers[0].cost;
      if (this.phase !== 'plan' || this.gold < cost || !this.previews.get(id)) return false;
      this.remember();
      this.gold -= cost;
      this.plants.set(
        id,
        Object.assign(position(id), stats(0), {
          id,
          spent: cost,
          committed: 0,
          type: 0,
          level: 0,
          cd: 0,
          lock: null,
          charge: 0,
        })
      );
      this.refreshPaths();
      return true;
    }
    price(id, kind) {
      const t = this.plants.get(id);
      if (!t) return Infinity;
      if (t.type === 0)
        return Number.isInteger(kind) && kind > 0 && kind <= this.map.forms ? towers[kind].cost : Infinity;
      return t.type === kind ? (upgradeCosts[t.level] ?? Infinity) : Infinity;
    }
    upgrade(id, kind) {
      const cost = this.price(id, kind);
      if (!(this.phase === 'plan' || this.active) || cost > this.gold) return false;
      this.remember();
      const t = this.plants.get(id);
      this.gold -= cost;
      t.spent += cost;
      if (this.active) t.committed = t.spent;
      if (t.type) t.level++;
      t.type = kind;
      Object.assign(t, stats(kind, t.level));
      return true;
    }
    refund(id) {
      const { spent, committed } = this.plants.get(id);
      return spent - committed + Math.floor((committed * 7) / 10);
    }
    sell(id) {
      if (this.phase !== 'plan' || !this.plants.has(id)) return false;
      this.remember();
      this.gold += this.refund(id);
      this.plants.delete(id);
      this.refreshPaths();
      return true;
    }
    start() {
      if (this.phase !== 'plan') return false;
      this.history.length = 0;
      this.elapsed = 0;
      this.paidLater = 0;
      this.spawned = 0;
      for (const t of this.plants.values()) {
        t.lock = null;
        t.charge = 0;
        t.cd = 0;
        t.committed = t.spent;
      }
      this.phase = 'fight';
      return true;
    }
    pause() {
      if (this.active) this.phase = this.phase === 'pause' ? 'fight' : 'pause';
    }
    spawn(spec) {
      const path = this.paths[spec.door];
      this.enemies.push(
        Object.assign(position(path[0]), spec, {
          life: spec.hp,
          path,
          walked: 0,
          left: path.length - 1,
          venom: 0,
          poisonTime: 0,
          slow: 0,
          hit: 0,
        })
      );
    }
    haste(t) {
      let best = 0;
      for (const id of neighbors[t.id]) best = Math.max(best, this.plants.get(id)?.haste || 0);
      return best;
    }
    strike(e, amount, type) {
      if (e.life <= 0) return;
      e.life -= amount * (1 - (e.resist[type] || 0));
      e.hit = 0.11;
      if (e.life > 0) return;
      this.gold += e.bounty;
      this.emit('kill', e, null, e.bounty);
      let bloom = null;
      for (const t of this.plants.values()) {
        if (t.burst && (!bloom || t.burst > bloom.burst) && distance(t, e) <= t.range) bloom = t;
      }
      if (bloom) this.blast(e, bloom.blast, bloom.burst, 7);
    }
    blast(point, radius, damage, type) {
      this.emit(type === 7 ? 'bloom' : 'blast', point, null, radius);
      for (const e of this.enemies)
        if (e.life > 0 && distance(e, point) <= radius) this.strike(e, damage, type);
    }
    fire(t, dt) {
      if (t.type === 8) return;
      if (t.type === 2) {
        if (t.lock && (t.lock.life <= 0 || distance(t.lock, t) > t.range)) t.lock = null;
        if (t.lock) t.charge += dt;
      }
      t.cd -= dt * (1 + this.haste(t));
      if (t.cd > 0) return;
      const near = this.enemies.filter((e) => e.life > 0 && distance(t, e) <= t.range);
      if (!near.length) {
        t.cd = 0;
        return;
      }
      t.cd += 1 / t.rate;
      let target = near.reduce((a, b) => (a.left <= b.left ? a : b));
      if (t.type === 2) {
        if (!t.lock) {
          t.lock = near.reduce((a, b) => (a.life >= b.life ? a : b));
          t.charge = 0;
        }
        this.emit('focus', t, t.lock);
        this.strike(t.lock, t.damage * (1 + (t.max - 1) * Math.min(t.charge / 3, 1)), 2);
      } else if (t.type === 3) {
        let max = 0;
        for (const candidate of near) {
          const count = near.filter((e) => distance(candidate, e) <= t.blast).length;
          if (count > max) {
            target = candidate;
            max = count;
          }
        }
        // Capture the point now. A faster pack may run clear before impact.
        const shell = { x: target.x, y: target.y, damage: t.damage, radius: t.blast, delay: 0.65 };
        this.shells.push(shell);
        this.emit('shell', t, shell);
      } else if (t.type === 4) {
        const len = distance(t, target);
        const dx = (target.x - t.x) / len,
          dy = (target.y - t.y) / len;
        this.emit('beam', t, { x: t.x + dx * t.range, y: t.y + dy * t.range });
        for (const e of near) {
          const u = e.x - t.x,
            v = e.y - t.y;
          if (u * dx + v * dy >= 0 && Math.abs(dx * v - dy * u) <= 0.42) this.strike(e, t.damage, 4);
        }
      } else {
        if (t.type === 5) {
          target = near.reduce((a, b) => (a.poisonTime <= b.poisonTime ? a : b));
          if (t.dot >= target.venom || target.poisonTime <= 0) {
            target.poisonTime = t.duration;
            target.venom = t.dot;
          }
        }
        this.emit('shot', t, target, t.type);
        this.strike(target, t.damage, t.type);
      }
    }
    move(e, dt, frost) {
      if (e.life <= 0) return;
      e.hit = Math.max(0, e.hit - dt);
      if (e.poisonTime > 0) {
        this.strike(e, e.venom * Math.min(dt, e.poisonTime), 5);
        e.poisonTime = Math.max(0, e.poisonTime - dt);
        if (e.life <= 0) return;
      }
      e.slow = 0;
      for (const t of frost) if (distance(t, e) <= t.range) e.slow = Math.max(e.slow, t.slow);
      e.slow *= 1 - (e.resist[6] || 0);
      e.walked += dt * e.speed * (1 - e.slow);
      e.left = e.path.length - 1 - e.walked;
      if (e.left <= 0) {
        this.hp = Math.max(0, this.hp - e.harm);
        this.paidLater += e.bounty;
        this.emit('leak', position(gate), null, e.harm);
        e.life = 0;
        return;
      }
      const i = Math.floor(e.walked),
        a = e.path[i],
        b = e.path[i + 1],
        p = e.walked - i;
      e.x = x(a) + (x(b) - x(a)) * p;
      e.y = y(a) + (y(b) - y(a)) * p;
      if (x(a) !== x(b)) e.facing = Math.sign(x(b) - x(a));
    }
    tick() {
      if (this.phase !== 'fight') return;
      this.elapsed += step;
      const queue = this.wave.wave;
      while (this.spawned < queue.length && queue[this.spawned].time <= this.elapsed)
        this.spawn(queue[this.spawned++]);
      const frost = Array.from(this.plants.values()).filter((t) => t.slow);
      for (const e of this.enemies) this.move(e, step, frost);
      if (!this.hp) {
        this.phase = 'lost';
        return;
      }
      for (const s of this.shells) {
        s.delay -= step;
        if (s.delay <= 0) this.blast(s, s.radius, s.damage, 3);
      }
      this.shells = this.shells.filter((s) => s.delay > 0);
      for (const t of this.plants.values()) this.fire(t, step);
      this.enemies = this.enemies.filter((e) => e.life > 0);
      if (this.spawned === queue.length && !this.enemies.length) {
        this.gold += this.paidLater;
        this.shells.length = 0;
        if (this.waveIndex === this.map.waves.length - 1) this.phase = 'won';
        else {
          this.waveIndex++;
          this.phase = 'plan';
        }
      }
    }
  }
  return Object.assign({}, data, { Run, step, routes });
})(typeof module !== 'undefined' ? require('./campaign.js') : Campaign);
if (typeof module !== 'undefined') module.exports = Thornkeep;
