// A run owns all mutable rules. Rendering observes it and consumes optional effects.
const Thornkeep = ((data, Garden, Planning, Reports) => {
  const { enemy, towers, upgradeCosts, stats, neighbors, surrounding, x, y, width, height, edgeTile } = data;
  const step = 1 / 30;
  const planningSeconds = 5;
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const position = (id) => ({ x: x(id), y: y(id) });
  const leader = (a, b) => (a.left <= b.left ? a : b);

  // Only the center of the burst has to be in reach. Frost favors fresh targets.
  function groupTarget(t, near, enemies) {
    let best = near[0],
      most = -1;
    for (const center of near) {
      let count = 0;
      for (const e of enemies) {
        if (e.life <= 0 || distance(center, e) > t.blast) continue;
        if (!t.slow || !e.slowTime) count++;
      }
      if (count > most || (count === most && center.left < best.left)) {
        best = center;
        most = count;
      }
    }
    return best;
  }

  // Grid coordinates denote tile centers. The outer edge is half a tile farther.
  function edgeDistance(pos, direction, size) {
    if (!direction) return Infinity;
    return ((direction > 0 ? size : 0) - 0.5 - pos) / direction;
  }

  // One reverse flood fill serves all entrances and any enemies already in the lane.
  function distances(map, plants, extra) {
    const { gate } = map;
    const dist = new Int16Array(neighbors.length).fill(-1);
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
    return dist;
  }

  // Choose one deterministic successor per square, so merged routes stay merged.
  function pathFrom(map, dist, at) {
    const { gate } = map;
    const exit = edgeTile(gate);
    const bend = Math.max(3, Math.min(height - 4, y(gate)));
    const path = [at];
    while (at !== gate) {
      const choices = neighbors[at].filter((n) => dist[n] === dist[at] - 1);
      // Prefer a bend towards the middle over hugging the edge of the clearing.
      const dx = x(gate) - x(at);
      const vertical = Math.abs(x(exit) - x(at)) <= width / 2 && y(at) !== bend;
      const preferred = vertical
        ? choices.find((n) => y(n) === y(at) + Math.sign(bend - y(at)))
        : choices.find((n) => x(n) === x(at) + Math.sign(dx));
      at = preferred ?? choices[0];
      path.push(at);
    }
    return path;
  }

  function routes(map, plants, extra = -1, blocked = []) {
    const dist = distances(map, plants, extra);
    const result = [];
    for (const door of map.entrances) {
      if (dist[door] <= 0) blocked.push(door);
      else result.push(pathFrom(map, dist, door));
    }
    return blocked.length ? null : result;
  }

  function reroute(map, dist, e) {
    const i = Math.floor(e.walked);
    const a = e.path[i],
      b = e.path[i + 1],
      progress = e.walked - i;
    // Keep an unfinished step at its exact position, even when it must reverse.
    if (!progress) {
      e.path = pathFrom(map, dist, a);
      e.walked = 0;
    } else if (dist[a] < dist[b]) {
      e.path = [b, ...pathFrom(map, dist, a)];
      e.walked = 1 - progress;
    } else {
      e.path = [a, ...pathFrom(map, dist, b)];
      e.walked = progress;
    }
    e.left = e.path.length - 1 - e.walked;
  }

  class Run {
    constructor(source = 0, emit = () => {}, difficulty = data.normal) {
      // A campaign index or an already generated clearing. Retain the latter for exact retries.
      this.source = source;
      this.mapId = Number.isInteger(source) ? source : null;
      this.map = this.mapId === null ? source : data.mapFor(source, difficulty);
      this.custom = this.map.custom;
      this.difficulty = this.custom ? data.difficultyNamed(this.custom.difficulty) : difficulty;
      this.forms = this.custom?.towers ?? towers.slice(1, this.map.forms + 1).map((t) => t.id);
      this.selling = this.custom?.selling ?? 100;
      this.emit = emit;
      this.phase = 'plan';
      this.waveIndex = 0;
      this.autoStart = false;
      this.waited = 0;
      this.gold = this.custom?.gold ?? 50;
      this.maxHp = this.custom?.health ?? 100;
      this.hp = this.maxHp;
      this.history = [];
      this.statistics = new Reports.Ledger();
      this.plants = new Map();
      this.enemies = [];
      this.silk = new Map();
      this.shells = [];
      this.planner = new Planning(this, routes);
      this.refreshPaths();
      this.garden = this.custom && Garden.active(this.custom).length ? new Garden.State(this) : null;
    }
    get healthLabel() {
      return this.custom ? this.hp + '/' + this.maxHp : this.hp + '%';
    }
    get wave() {
      return this.map.waves[this.waveIndex];
    }
    get active() {
      return this.phase === 'fight' || this.phase === 'pause';
    }
    toggleAutoStart() {
      this.autoStart = !this.autoStart;
      this.waited = 0;
    }
    get countdown() {
      return this.autoStart &&
        this.phase === 'plan' &&
        !this.planner.mode &&
        this.waveIndex &&
        !this.garden?.choices.length
        ? Math.ceil(planningSeconds - this.waited)
        : 0;
    }
    advanceCountdown(seconds) {
      if (!this.countdown) return false;
      this.waited += seconds;
      return this.waited >= planningSeconds;
    }
    get waveAction() {
      if (this.countdown) return 'Start in ' + this.countdown + 's';
      if (this.phase === 'plan') return 'Start wave';
      if (this.active) return this.phase === 'fight' ? 'Pause' : 'Resume';
      return 'Results';
    }

    refreshPaths() {
      this.paths = routes(this.map, this.plants);
      this.planner.reset();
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
          blueprint: new Set(this.planner.cells),
          plants: new Map(Array.from(this.plants, ([id, t]) => [id, Object.assign({}, t)])),
        });
    }
    undo() {
      if (this.phase !== 'plan' || !this.history.length) return false;
      const snapshot = this.history.pop();
      this.gold = snapshot.gold;
      this.planner.cells = snapshot.blueprint;
      this.plants = snapshot.plants;
      this.refreshPaths();
      return true;
    }
    placement(id) {
      if (!(this.phase === 'plan' || this.active) || !this.previews.has(id)) return null;
      if (!this.previews.get(id)) return { error: 'Keep a path open from every entrance' };
      if (this.gold < towers[0].cost) return { error: 'A bud costs 10 gold' };
      let dist;
      for (const e of this.enemies) {
        if (e.decoy) continue;
        const i = Math.floor(e.walked);
        if (e.path[i] === id || e.path[Math.ceil(e.walked)] === id)
          return { error: 'An enemy is crossing this square' };
        // A live enemy may be on a branch no longer used by any entrance.
        if (!e.path.includes(id, i)) continue;
        if (!dist) dist = distances(this.map, this.plants, id);
        if (dist[e.path[i]] <= 0) return { error: 'Keep a path open for every enemy' };
      }
      return { dist };
    }
    plant(id) {
      const placement = this.placement(id);
      if (!placement || placement.error) return false;
      this.remember();
      this.addBud(id);
      if (placement.dist)
        for (const e of this.enemies)
          if (!e.decoy && e.path.includes(id, Math.floor(e.walked))) reroute(this.map, placement.dist, e);
      this.refreshPaths();
      return true;
    }
    // Called after validating a live placement or the entire planned wall.
    addBud(id) {
      const cost = towers[0].cost;
      this.planner.cells.delete(id);
      this.gold -= cost;
      this.plants.set(
        id,
        Object.assign(position(id), stats(0), {
          id,
          serial: ++this.statistics.serial,
          spent: cost,
          type: 0,
          level: 0,
          cd: 0,
          lock: null,
          charge: 0,
        })
      );
      if (this.active) this.statistics.track(this.plants.get(id));
    }
    price(id, kind) {
      const t = this.plants.get(id);
      if (!t) return Infinity;
      if (t.type === 0) return this.forms.includes(kind) ? towers[kind].cost : Infinity;
      return t.type === kind ? (upgradeCosts[t.level] ?? Infinity) : Infinity;
    }
    upgrade(id, kind, branch) {
      const cost = this.price(id, kind);
      if (!(this.phase === 'plan' || this.active) || cost > this.gold) return false;
      const t = this.plants.get(id);
      if (branch !== undefined && (!t.type || t.level || (branch !== 1 && branch !== 2))) return false;
      this.remember();
      this.gold -= cost;
      t.spent += cost;
      if (t.type && !t.level) t.branch = branch || 1;
      if (t.type) t.level++;
      t.type = kind;
      const next = stats(kind, t.level, t.branch);
      if (t.digest) t.cd *= next.digest / t.digest;
      Object.assign(t, next);
      if (t.graft) this.applyGraft(t);
      this.planner.heat = null;
      return true;
    }
    graft(id, trait) {
      const t = this.plants.get(id);
      if (!t || !(this.phase === 'plan' || this.active) || !this.garden?.partners(t).includes(trait))
        return false;
      this.remember();
      t.graft = trait;
      this.applyGraft(t);
      return true;
    }
    applyGraft(t) {
      const level = t.level - 2;
      if ([2, 3, 4, 10, 11].includes(t.graft)) {
        // A grafted second attack has its own cooldown and lock.
        t.extra = Object.assign(
          { id: t.id, x: t.x, y: t.y, type: t.graft, pollen: t.graft, cd: 0, charge: 0 },
          t.extra,
          stats(t.graft, level),
          { level, record: t.record }
        );
      } else if (t.graft === 7) t.aura = Object.assign({ type: 7, record: t.record }, stats(7, level));
    }
    refund(id) {
      return Math.floor((this.plants.get(id).spent * this.selling) / 100);
    }
    sell(id) {
      if (!this.selling || this.phase !== 'plan' || !this.plants.has(id)) return false;
      this.remember();
      this.gold += this.refund(id);
      this.plants.delete(id);
      this.refreshPaths();
      return true;
    }
    start() {
      if (this.phase !== 'plan' || this.garden?.choices.length) return false;
      this.planner.open('');
      this.garden?.resetWave();
      this.waited = 0;
      this.history.length = 0;
      this.elapsed = 0;
      this.paidLater = 0;
      this.spawned = 0;
      this.statistics.start(this.plants);
      for (const t of this.plants.values()) {
        for (const attack of t.extra ? [t, t.extra] : [t]) {
          attack.lock = null;
          attack.charge = 0;
          attack.rememberFor = 0;
          attack.cd = 0;
        }
      }
      this.phase = 'fight';
      return true;
    }
    pause() {
      if (this.active) this.phase = this.phase === 'pause' ? 'fight' : 'pause';
    }
    spawn(spec, parent) {
      const path = parent ? parent.path : this.paths[spec.door];
      const e = Object.assign(position(path[0]), spec, {
        life: spec.hp,
        path,
        walked: 0,
        left: path.length - 1,
        age: 0,
        traveled: 0,
        plates: spec.key === 'c' || spec.key === 'C' ? spec.crystals ?? 3 : 0,
        venom: 0,
        poisonTime: 0,
        slow: 0,
        slowTime: 0,
        hit: 0,
      });
      this.enemies.push(e);
      if (!parent) this.garden?.spawn(e);
      return e;
    }
    // Children inherit the live route but never a bounty, carrier or spawn slot.
    summon(parent, key, speed, decoyAt, index) {
      const kind = data.species[key];
      // Only the boss receives the bonus for a return visit.
      const base = (parent.baseHp ?? parent.hp) / data.species[parent.key].hp;
      const decoy = decoyAt !== undefined;
      const hp = Math.max(1, Math.round(base * (decoy ? 1 : kind.hp)));
      const e = this.spawn(
        Object.assign({}, kind, {
          key,
          speed,
          hp,
          index,
          door: parent.door,
          resist: {},
          bounty: 0,
        }),
        parent
      );
      e.walked = decoy ? decoyAt : parent.walked;
      e.left = e.path.length - 1 - e.walked;
      if (decoy) {
        Object.assign(e, position(e.path[decoyAt]), { decoy: true, harm: 0, sprite: parent.sprite });
      } else {
        e.x = parent.x;
        e.y = parent.y;
      }
    }
    soloTarget(source) {
      let best;
      for (const id of surrounding[source.id]) {
        const t = this.plants.get(id);
        if (t && !t.haste && (!best || t.spent > best.spent)) best = t;
      }
      return best?.id;
    }
    beaconBonus(t, dt = null, extra = 0) {
      let best = 0;
      let owner;
      for (const id of surrounding[t.id]) {
        const source = this.plants.get(id);
        if (source?.solo && this.soloTarget(source) !== t.id) continue;
        const bonus = source?.haste || (source?.graft === 8 ? 0.3 : 0);
        if (bonus > best) {
          best = bonus;
          owner = source;
        }
      }
      if (dt !== null && this.garden && this.active)
        for (const p of this.garden.sprouts)
          if (p.haste > best && surrounding[t.id].includes(p.id)) {
            best = p.haste;
            owner = p;
          }
      // Only count accelerated cooldown, never idle time or the unused part of a tick.
      if (dt && owner?.record && t.cd > 0)
        owner.record.boost += best * Math.min(dt, t.cd / (1 + best + extra));
      return best;
    }
    haste(t, dt = 0) {
      if (t.haste) return 0;
      const extra = this.garden ? this.garden.haste(t) : 0;
      return this.beaconBonus(t, dt, extra) + extra;
    }
    strike(e, amount, type, record, bloom = null, poison = null) {
      if (e.life <= 0) return;
      const before = e.life;
      if (e.decoy) {
        e.life -= amount;
        return;
      }
      let multiplier = 1 - (e.resist[type] || 0);
      if (type !== 11) multiplier *= 1 - enemy.shield(this, e);
      if (e.plates && amount > 0) {
        e.plates--;
        multiplier *= 0.2;
      }
      e.life -= amount * multiplier;
      let removed = before - Math.max(0, e.life);
      // Cashing in another tower's poison remains a single hit for enemy phases.
      if (poison) {
        const paid = Math.min(removed, poison.amount * multiplier);
        if (poison.record) {
          poison.record.damage += paid;
          if (paid >= before) poison.record.kills++;
        }
        removed -= paid;
      }
      if (record && removed > 0) {
        record.damage += removed;
        if (e.life <= 0) record.kills++;
      }
      e.hit = 0.11;
      if (e.life > 0) {
        if (e.life < before) enemy.damaged(this, e);
        return;
      }
      if (e.spread && e.poisonTime > 0) {
        const other = this.enemies.find((u) => u.life > 0 && u.poisonTime <= 0 && distance(e, u) <= e.spread);
        if (other) {
          other.venom = e.venom;
          other.poisonRecord = e.poisonRecord;
          other.poisonTime = e.poisonTime;
          this.emit('venom', other);
        }
      }
      if (e.key === 'W') this.silk.clear();
      this.gold += e.bounty;
      this.emit('kill', e, null, e.bounty);
      this.garden?.death(e);
      // A chain carries its original Bloom unless a stronger one covers the kill.
      for (const t of this.plants.values()) {
        const aura = t.aura || t;
        if (aura.burst && (!bloom || aura.burst > bloom.burst) && distance(t, e) <= aura.range) bloom = aura;
      }
      if (this.garden)
        for (const p of this.garden.sprouts) {
          if (p.burst && (!bloom || p.burst > bloom.burst) && distance(p, e) <= p.range) bloom = p;
        }
      if (bloom) this.blast(e, bloom);
    }
    blast(point, attack) {
      const { type, blast, damage, burst } = attack;
      this.emit(burst ? 'bloom' : attack.slow ? 'frost' : 'blast', point, null, blast);
      for (const e of this.enemies) {
        if (e.life <= 0 || e === attack.host || distance(e, point) > blast) continue;
        if (attack.graft || attack.pollen) this.garden.hit(attack, e);
        if (attack.slow) {
          const slow = attack.slow * (1 - (e.resist[type] || 0));
          if (slow > 0 && slow >= e.slow) {
            e.slow = slow;
            e.slowTime = attack.duration;
            e.slowRecord = attack.record;
          }
        }
        this.strike(e, burst || damage, type, attack.record, burst ? attack : null);
      }
    }
    beam(t, target, enemies, reflected = false) {
      const len = distance(t, target);
      if (!len) return;
      let mirror = null;
      const dx = (target.x - t.x) / len,
        dy = (target.y - t.y) / len;
      let reach = Math.min(edgeDistance(t.x, dx, width), edgeDistance(t.y, dy, height));
      let pierced = 0;
      if (t.pierce) enemies.sort((a, b) => distance(a, t) - distance(b, t));
      for (const e of enemies) {
        const u = e.x - t.x,
          v = e.y - t.y;
        const along = u * dx + v * dy;
        if (along >= 0 && Math.abs(dx * v - dy * u) <= t.beamWidth / 2) {
          // A unit can still be on the short trail beyond the grid.
          reach = Math.max(reach, along);
          if (!reflected && this.garden?.levels.crystal && e.slowTime > 0 && !mirror) mirror = e;
          if (t.graft || t.pollen) this.garden.hit(t, e);
          this.strike(e, t.damage * (1 + (t.pierce || 0) * Math.min(5, pierced++)), 4, t.record);
        }
      }
      this.emit('beam', t, { x: t.x + dx * reach, y: t.y + dy * reach }, t.beamWidth);
      if (mirror) {
        const others = enemies.filter((e) => e.life > 0 && distance(mirror, e) > 0);
        if (others.length)
          this.beam(
            { x: mirror.x, y: mirror.y, damage: t.damage, beamWidth: t.beamWidth, record: t.record },
            others.reduce(leader),
            others,
            true
          );
      }
    }
    directHit(t, target, damage = t.damage, poison) {
      if (t.graft || t.pollen) this.garden.hit(t, target);
      if (t.graft === 9 && target.life <= target.hp / 2) damage *= 1.5;
      if (t.graft === 12) damage *= 1 + distance(t, target) * 0.1;
      this.strike(target, damage, t.type, t.record, null, poison);
    }
    shot(t, target, damage) {
      this.emit('shot', t, target, t.type);
      this.directHit(t, target, damage);
    }
    thunder(t, target) {
      const hit = new Set();
      let from = t;
      while (target) {
        this.emit('thunder', from, target);
        this.directHit(t, target);
        hit.add(target);
        if (hit.size > t.jumps) break;
        // A jump starts at the last impact, even if it killed its target.
        from = target;
        target = null;
        let nearest = t.jumpRange;
        for (const e of this.enemies) {
          if (e.life <= 0 || e === t.host || hit.has(e)) continue;
          const d = distance(from, e);
          if (d <= nearest) {
            target = e;
            nearest = d;
          }
        }
      }
    }
    fire(t, dt) {
      if (t.type === 8) return;
      if (t.type === 2) {
        if (t.lock && (t.lock.life <= 0 || distance(t.lock, t) > t.range)) {
          t.lock = null;
          t.rememberFor = t.memory || 0;
        }
        if (t.lock) t.charge = Math.min(1, t.charge + dt / 3);
        else if (t.rememberFor > 0) t.rememberFor -= dt;
        else t.charge = 0;
      }
      t.cd -= dt * (1 + this.haste(t, dt));
      const near = t.cd <= 0 ? [] : null;
      if (!near && !t.record) return;
      for (const e of this.enemies) {
        // Most pairs are far apart. Check the box before measuring the exact range.
        if (Math.abs(t.x - e.x) > t.range || Math.abs(t.y - e.y) > t.range) continue;
        if (e.life <= 0 || e === t.host || (t.digest && e.key !== 'a' && e.key !== 'r')) continue;
        if (distance(t, e) > t.range) continue;
        if (t.record) {
          if (!e.seen) e.seen = new Set();
          if (!e.seen.has(t.record)) {
            e.seen.add(t.record);
            t.record.targets++;
          }
        }
        if (near) near.push(e);
      }
      if (!near) return;
      if (!near.length) {
        t.cd = 0;
        return;
      }
      t.cd += t.digest || 1 / t.rate;
      const before = t.graft === 1 ? this.garden.kills : 0;
      if (t.type === 2) {
        if (!t.lock) t.lock = near.reduce((a, b) => (a.life >= b.life ? a : b));
        this.emit('focus', t, t.lock, t.charge);
        this.directHit(t, t.lock, t.damage * (1 + (t.max - 1) * t.charge));
      } else if (t.type === 3) {
        const target = groupTarget(t, near, this.enemies);
        // Capture the point now. A faster pack may run clear before impact.
        const shell = {
          x: target.x,
          y: target.y,
          type: t.type,
          host: t.host,
          record: t.record,
          graft: t.graft,
          pollen: t.pollen,
          damage: t.damage,
          blast: t.blast,
          delay: t.delay,
        };
        this.shells.push(shell);
        this.emit('shell', t, shell, t.delay);
      } else if (t.type === 4) {
        this.beam(t, near.reduce(leader), near);
      } else if (t.type === 5) {
        const target = t.concentrate
          ? near.reduce((a, b) => (a.life >= b.life ? a : b))
          : near.reduce((a, b) => (a.poisonTime <= b.poisonTime ? a : b));
        const remaining = target.venom * target.poisonTime;
        const poison = remaining ? { amount: remaining, record: target.poisonRecord } : null;
        if (remaining > 0) this.emit('venom', target);
        target.poisonTime = t.duration;
        target.spread = t.spread;
        target.venom = t.dot;
        target.poisonRecord = t.record;
        this.emit('shot', t, target, t.type);
        this.directHit(t, target, t.damage + remaining, poison);
      } else if (t.type === 6) {
        const target = groupTarget(t, near, this.enemies);
        this.emit('shot', t, target, t.type);
        this.blast(target, t);
      } else if (t.type === 9) {
        const target = near.reduce((a, b) => (a.life === b.life ? leader(a, b) : a.life < b.life ? a : b));
        this.shot(
          t,
          target,
          t.damage * (target.life <= target.hp * (t.threshold || 0.5) ? 1 + t.finisher : 1)
        );
      } else if (t.type === 10) {
        this.thunder(t, near.reduce(leader));
      } else if (t.type === 11) {
        const target = near.reduce(leader);
        this.emit('bite', t, target);
        if (t.graft || t.pollen) this.garden.hit(t, target);
        this.strike(target, target.life, t.type, t.record);
      } else if (t.type === 12) {
        const target = near.reduce((a, b) => (distance(t, a) >= distance(t, b) ? a : b));
        this.shot(t, target, t.damage * (1 + distance(t, target) * t.perTile));
      } else {
        let target = near.reduce(leader);
        this.shot(t, target);
        for (let left = t.followUps || 0; left > 0 && target.life <= 0 && !target.decoy; left--) {
          const survivors = near.filter((e) => e.life > 0);
          if (!survivors.length) break;
          target = survivors.reduce(leader);
          this.shot(t, target);
        }
      }
      if (t.graft === 1 && this.garden.kills > before) {
        const next = near.filter((e) => e.life > 0);
        if (next.length)
          this.shot(
            { x: t.x, y: t.y, type: 1, record: t.record },
            next.reduce(leader),
            stats(1, t.level - 2).damage
          );
      }
    }
    move(e, dt) {
      if (e.life <= 0) return;
      e.age += dt;
      e.hit = Math.max(0, e.hit - dt);
      if (e.poisonTime > 0) {
        this.strike(e, e.venom * Math.min(dt, e.poisonTime), 5, e.poisonRecord);
        e.poisonTime = Math.max(0, e.poisonTime - dt);
        if (e.life <= 0) return;
      }
      const previous = Math.floor(e.walked);
      const slowed = Math.min(dt, e.slowTime);
      if (e.decoy) {
        if (e.age >= 2) e.life = 0;
        return;
      }
      const pace = enemy.pace(this, e, dt);
      if (slowed && pace && e.slowRecord) e.slowRecord.chill += slowed;
      const advance = pace * e.speed * (dt - slowed * e.slow);
      e.walked += advance;
      e.traveled += advance;
      this.statistics.visited.add(e.path[Math.min(Math.round(e.walked), e.path.length - 1)]);
      e.slowTime -= slowed;
      if (e.slowTime <= 0) e.slow = 0;
      e.left = e.path.length - 1 - e.walked;
      if (e.left <= 0) {
        if (e.key === 'W') this.silk.clear();
        this.hp = Math.max(0, this.hp - e.harm);
        this.paidLater += e.bounty;
        this.emit('leak', position(this.map.gate), null, e.harm);
        e.life = 0;
        return;
      }
      const i = Math.floor(e.walked),
        a = e.path[i],
        b = e.path[i + 1],
        p = e.walked - i;
      e.x = x(a) + (x(b) - x(a)) * p;
      e.y = y(a) + (y(b) - y(a)) * p;
      if (i !== previous) {
        const bend = a - e.path[i - 1] !== b - a;
        if (bend) this.garden?.turn(e, a);
        if (e.life <= 0) return;
        enemy.arrive(this, e, i, bend);
      }
      if (e.key === 'F' && !e.hatched && e.traveled >= e.left) enemy.hatch(this, e);
      if (x(a) !== x(b)) e.facing = Math.sign(x(b) - x(a));
    }
    tick() {
      if (this.phase !== 'fight') return;
      this.elapsed += step;
      const queue = this.wave.wave;
      while (this.spawned < queue.length && queue[this.spawned].time <= this.elapsed)
        this.spawn(queue[this.spawned++]);
      for (const [id, trail] of this.silk) if (trail.until <= this.elapsed) this.silk.delete(id);
      // A hatch or projection created during movement takes its first step next tick.
      const moving = this.enemies.length;
      for (let i = 0; i < moving; i++) this.move(this.enemies[i], step);
      if (!this.hp) {
        this.phase = 'lost';
        this.statistics.finish(this);
        return;
      }
      for (const s of this.shells) {
        s.delay -= step;
        if (s.delay <= 0) this.blast(s, s);
      }
      this.shells = this.shells.filter((s) => s.delay > 0);
      for (const t of this.plants.values()) {
        this.fire(t, step);
        if (t.extra) this.fire(t.extra, step);
      }
      if (this.garden) for (const t of this.garden.sprouts) this.fire(t, step);
      this.enemies = this.enemies.filter((e) => e.life > 0);
      if (this.spawned === queue.length && !this.enemies.some((e) => !e.decoy)) {
        this.enemies.length = 0;
        this.silk.clear();
        this.statistics.finish(this);
        this.gold += this.paidLater;
        this.shells.length = 0;
        if (this.waveIndex === this.map.waves.length - 1) this.phase = 'won';
        else {
          this.waveIndex++;
          this.phase = 'plan';
          this.garden?.draft();
        }
      }
    }
  }
  return Object.assign({}, data, { Run, step, routes, Garden });
})(
  typeof module !== 'undefined' ? require('./campaign.js') : Campaign,
  typeof module !== 'undefined' ? require('./garden.js') : Garden,
  typeof module !== 'undefined' ? require('./planning.js') : Planner,
  typeof module !== 'undefined' ? require('./statistics.js') : Statistics
);
if (typeof module !== 'undefined') module.exports = Thornkeep;
