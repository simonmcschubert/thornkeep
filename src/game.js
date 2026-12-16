// A run owns all mutable rules. Rendering observes it and consumes optional effects.
const Thornkeep = ((data, Garden, Planning, Reports, Effects, modes) => {
  const { enemy, towers, upgradeCosts, stats, neighbors, surrounding, x, y, width, height, edgeTile } = data;
  const step = 1 / 30;
  const planningSeconds = 5;
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const position = (id) => ({ x: x(id), y: y(id) });
  const leader = (a, b) => (a.left <= b.left ? a : b);

  function inRange(t, e, margin = 0) {
    const r = t.range + margin;
    // Most pairs are far apart. Check the box before measuring the exact range.
    return Math.abs(t.x - e.x) <= r && Math.abs(t.y - e.y) <= r &&
      e.life > 0 && (!t.digest || e.key === 'a' || e.key === 'r') && distance(t, e) <= r;
  }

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

  function trackTarget(t, e) {
    if (!t.record) return;
    if (!e.seen) e.seen = new Set();
    if (!e.seen.has(t.record)) {
      e.seen.add(t.record);
      t.record.targets++;
    }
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
    constructor(source = 0, emit = () => {}, difficulty = data.normal, modeId = modes.basic.id) {
      // A campaign index or an already generated clearing. Retain the latter for exact retries.
      this.source = source;
      this.mapId = Number.isInteger(source) ? source : null;
      this.map = this.mapId === null ? source : data.mapFor(source, difficulty);
      this.custom = this.map.custom;
      this.difficulty = this.custom ? data.difficultyNamed(this.custom.difficulty) : difficulty;
      this.modeId = this.custom ? null : modeId;
      const rules = this.custom || modes.rulesFor(modeId, this.mapId, this.map.forms);
      this.forms = rules.towers;
      this.selling = rules.selling;
      this.emit = emit;
      this.phase = 'plan';
      this.fraction = 0;
      this.resultsShown = false;
      this.waveIndex = 0;
      this.autoStart = false;
      this.waited = 0;
      this.gold = rules.gold;
      this.maxHp = rules.health;
      this.hp = this.maxHp;
      this.history = [];
      this.statistics = new Reports.Ledger();
      this.plants = new Map();
      this.enemies = [];
      this.flowers = [];
      this.thorns = new Map();
      this.silk = new Map();
      this.shells = [];
      this.planner = new Planning(this, routes);
      this.refreshPaths();
      this.garden = Garden.active(rules).length ? new Garden.State(this, rules) : null;
    }
    get fresh() {
      return this.phase === 'plan' && !this.waveIndex && !this.plants.size && !this.history.length &&
        !this.garden?.picks.length;
    }
    get healthLabel() {
      return this.custom ? this.hp + '/' + this.maxHp : String(this.hp);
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
      this.garden?.layout();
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
      if (this.gold < towers[0].cost) return { error: 'A Bud costs 10 gold' };
      let dist;
      for (const e of this.enemies) {
        if (e.decoy) continue;
        const i = Math.floor(e.walked);
        if (e.path[i] === id || e.path[Math.ceil(e.walked)] === id)
          return { error: 'An enemy is crossing this tile' };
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
      if (this.active) {
        this.statistics.track(this.plants.get(id));
        this.garden?.reflect(this.plants.get(id));
      }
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
      if (this.active) {
        this.garden?.reflect(t);
        if (t.thorns || t.pollen) this.indexFields();
      }
      this.planner.heat = null;
      return true;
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
      this.waited = 0;
      this.history.length = 0;
      this.elapsed = 0;
      this.fraction = 0;
      this.approaching = true;
      this.paidLater = 0;
      this.spawned = 0;
      this.bossKills = 0;
      this.statistics.start(this.plants);
      for (const t of this.plants.values()) {
        t.lock = null;
        t.charge = 0;
        t.rememberFor = 0;
        t.cd = 0;
      }
      this.garden?.resetWave();
      this.indexFields();
      this.phase = 'fight';
      return true;
    }
    pause() {
      if (this.active) this.phase = this.phase === 'pause' ? 'fight' : 'pause';
    }
    // Speed up the clock, never individual enemies. Leave room to react
    // before contact, including on an undefended path or a live reroute.
    nearDefense() {
      for (const e of this.enemies) {
        if (e.left <= 6) return true;
        for (const t of this.plants.values()) if (inRange(t, e, 1.5)) return true;
        if (this.garden)
          for (const t of this.garden.mirrors.values()) if (inRange(t, e, 1.5)) return true;
      }
      return false;
    }
    // Both clients consume real seconds one tick at a time so even a slow
    // frame returns to the selected rate precisely at the end of the approach.
    advanceFrame(seconds, speed) {
      if (this.phase !== 'fight') return this.phase === 'pause' ? 0 : seconds;
      const before = this.elapsed + this.fraction * step;
      while (seconds > 0 && this.phase === 'fight') {
        if (this.approaching && this.nearDefense()) this.approaching = false;
        const rate = this.approaching ? 4 : speed;
        const cost = ((1 - this.fraction) * step) / rate;
        if (seconds < cost) {
          this.fraction += (seconds * rate) / step;
          break;
        }
        seconds -= cost;
        this.fraction = 0;
        this.tick();
      }
      return this.elapsed + this.fraction * step - before;
    }
    spawn(spec, parent) {
      const path = parent ? parent.path : this.paths[spec.door];
      const e = Object.assign(position(path[0]), spec, {
        life: spec.hp,
        path,
        facing: parent ? parent.facing : path[1] - path[0],
        walked: 0,
        left: path.length - 1,
        age: 0,
        traveled: 0,
        plates: spec.key === 'c' || spec.key === 'C' ? spec.crystals ?? 3 : 0,
        venom: 0,
        poisonTime: 0,
        slow: 0,
        slowTime: 0,
      });
      this.enemies.push(e);
      if (!parent) this.garden?.spawn(e);
      return e;
    }
    // Children inherit the live route but never a bounty or spawn slot.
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
    // Index ground effects once per wave and when a live upgrade changes one.
    indexFields() {
      this.flowers.length = 0;
      this.thorns.clear();
      const index = (t) => {
        if (t.pollen) this.flowers.push(t);
        if (t.thorns) {
          for (const id of surrounding[t.id]) {
            if (!this.thorns.has(id)) this.thorns.set(id, []);
            this.thorns.get(id).push(t);
          }
        }
      };
      this.plants.forEach(index);
      this.garden?.mirrors.forEach(index);
      this.flowers.sort((a, b) => b.pollen - a.pollen);
    }
    flowerAt(e) {
      for (const t of this.flowers) if (distance(t, e) <= t.range) return t;
    }
    haste(t) {
      return t.thorns ? 0 : this.garden?.haste(t) || 0;
    }
    strike(e, amount, type, record, bloom = null, poison = null) {
      if (e.life <= 0) return;
      this.approaching = false;
      const before = e.life;
      if (e.decoy) {
        e.life -= amount;
        return;
      }
      const fx = this.garden?.fx;
      let multiplier = fx ? fx.multiplier(e, type) : 1 - (e.resist[type] || 0);
      if (type !== 11) multiplier *= 1 - enemy.shield(this, e);
      if (e.plates && amount > 0) {
        e.plates--;
        multiplier *= 0.2;
      }
      const hit = amount * multiplier;
      // Only the extra health actually removed belongs to the flower. The
      // attacker keeps the kill, including follow-up shots and poison payouts.
      const flower = type !== 8 && type !== 11 && this.flowerAt(e);
      const bonus = flower ? Math.max(0, Math.min(before - hit, hit * flower.pollen)) : 0;
      e.life -= hit + bonus;
      if (bonus) {
        trackTarget(flower, e);
        if (flower.mirror) this.garden.flash(flower);
        flower.record.assisted += bonus;
        flower.record.damage += bonus;
      }
      if (e.life < before) e.hit = 0.12;
      let removed = Math.min(before, hit);
      // Credit only the part of the mark that fit before overkill. Split
      // the unamplified hit between the attacker and any cashed-in poison.
      const mark = fx?.get(e, 'marked');
      if (mark?.record) {
        multiplier /= 1 + mark.bonus;
        const base = Math.min(before, amount * multiplier);
        mark.record.damage += removed - base;
        removed = base;
      }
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
      const killed = e.life <= 0;
      if (fx) {
        if (!killed && e.life < before) this.garden.hit(e);
        fx.damaged(e, before - Math.max(0, e.life));
      }
      if (!killed) {
        if (e.life > 0 && e.life < before) enemy.damaged(this, e);
        return;
      }
      if (e.spread && e.poisonTime > 0) {
        const other = this.enemies.find((u) => u.life > 0 && u.poisonTime <= 0 && distance(e, u) <= e.spread);
        if (other) {
          Effects.poison(other, e.venom, e.poisonTime, e.poisonRecord);
          this.emit('venom', other);
        }
      }
      if (e.key === 'W') this.silk.clear();
      this.gold += e.bounty;
      this.emit('kill', e, null, e.bounty);
      // A chain is one boss. Celebrate only if every segment was destroyed.
      if (e.boss && ++this.bossKills === e.size) this.emit('defeat', e);
      this.garden?.death(e);
      // A chain carries its original Bloom unless a stronger one covers the kill.
      for (const t of this.plants.values())
        if (t.burst && (!bloom || t.burst > bloom.burst) && distance(t, e) <= t.range) bloom = t;
      if (this.garden)
        for (const t of this.garden.mirrors.values())
          if (t.burst && (!bloom || t.burst > bloom.burst) && distance(t, e) <= t.range) bloom = t;
      if (bloom) this.blast(e, bloom);
    }
    blast(point, attack) {
      const { type, blast, damage, burst } = attack;
      if (attack.mirror && burst) this.garden.flash(attack);
      if (!attack.mirror) this.emit(burst ? 'bloom' : attack.slow ? 'frost' : 'blast', point, null, blast);
      for (const e of this.enemies) {
        if (e.life <= 0 || distance(e, point) > blast) continue;
        if (attack.slow) {
          const slow = attack.slow * (this.garden?.fx.get(e, 'cursed') ? 1 : 1 - (e.resist[type] || 0));
          if (slow > 0 && slow >= e.slow) Effects.chill(e, slow, attack.duration, attack.record);
        }
        this.strike(e, burst || damage, type, attack.record, burst ? attack : null);
      }
    }
    enterTile(e, id) {
      const plants = this.thorns.get(id);
      if (!plants) return;
      for (const t of plants) {
        if (e.life <= 0) break;
        trackTarget(t, e);
        if (t.mirror) this.garden.flash(t);
        else this.emit('thorns', e);
        if (!e.pricks) e.pricks = new Map();
        const key = t.mirror ? -t.id : t.id;
        const repeats = e.pricks.get(key) || 0;
        e.pricks.set(key, Math.min(4, repeats + 1));
        if (t.snare) {
          const slow = t.snare * (this.garden?.fx.get(e, 'cursed') ? 1 : 1 - (e.resist[t.type] || 0));
          if (slow > 0 && (slow > e.slow || (slow === e.slow && e.slowTime < 1)))
            Effects.chill(e, slow, 1, t.record);
        }
        this.directHit(t, e, t.damage * (1 + t.barbs * repeats));
      }
    }
    directHit(t, target, damage = t.damage, poison) {
      this.strike(target, damage, t.type, t.record, null, poison);
    }
    shot(t, target, damage) {
      if (!t.mirror) this.emit('shot', t, target, t.type);
      this.directHit(t, target, damage);
    }
    thunder(t, target) {
      const hit = new Set();
      let from = t;
      while (target) {
        if (!t.mirror) this.emit('thunder', from, target, hit.size);
        this.directHit(t, target);
        hit.add(target);
        if (hit.size > t.jumps) break;
        // A jump starts at the last impact, even if it killed its target.
        from = target;
        target = null;
        let nearest = t.jumpRange;
        for (const e of this.enemies) {
          if (e.life <= 0 || hit.has(e)) continue;
          const d = distance(from, e);
          if (d <= nearest) {
            target = e;
            nearest = d;
          }
        }
      }
    }
    fire(t, dt) {
      if (t.thorns) return;
      if (t.type === 2) {
        if (t.lock && (t.lock.life <= 0 || distance(t.lock, t) > t.range)) {
          t.lock = null;
          t.rememberFor = t.memory || 0;
        }
        if (t.lock) t.charge = Math.min(1, t.charge + dt / 3);
        else if (t.rememberFor > 0) t.rememberFor -= dt;
        else t.charge = 0;
      }
      t.cd -= dt * (1 + this.haste(t));
      const near = t.cd <= 0 ? [] : null;
      if (!near && !t.record) return;
      for (const e of this.enemies) {
        if (!inRange(t, e)) continue;
        trackTarget(t, e);
        if (near) near.push(e);
      }
      if (!near) return;
      if (!near.length) {
        t.cd = 0;
        return;
      }
      t.cd += t.digest || 1 / t.rate;
      if (t.mirror) this.garden.flash(t);
      if (t.type === 2) {
        if (!t.lock) t.lock = near.reduce((a, b) => (a.life >= b.life ? a : b));
        if (!t.mirror) this.emit('focus', t, t.lock, t.charge);
        this.directHit(t, t.lock, t.damage * (1 + (t.max - 1) * t.charge));
      } else if (t.type === 3) {
        const target = groupTarget(t, near, this.enemies);
        // Capture the point now. A faster pack may run clear before impact.
        const shell = {
          x: target.x,
          y: target.y,
          type: t.type,
          mirror: t.mirror,
          record: t.record,
          damage: t.damage,
          blast: t.blast,
          delay: t.delay,
        };
        this.shells.push(shell);
        if (!t.mirror) this.emit('shell', t, shell, t.delay);
      } else if (t.type === 5) {
        const target = t.concentrate
          ? near.reduce((a, b) => (a.life >= b.life ? a : b))
          : near.reduce((a, b) => (a.poisonTime <= b.poisonTime ? a : b));
        if (t.mirror) {
          this.garden.fx.apply(target, 'poisoned', { damage: t.dot, duration: t.duration, record: t.record });
          this.directHit(t, target);
          return;
        }
        const remaining = target.venom * target.poisonTime;
        const poison = remaining ? { amount: remaining, record: target.poisonRecord } : null;
        if (remaining > 0) this.emit('venom', target);
        Effects.poison(target, t.dot, t.duration, t.record, t.spread);
        this.emit('shot', t, target, t.type);
        this.directHit(t, target, t.damage + remaining, poison);
      } else if (t.type === 6) {
        const target = groupTarget(t, near, this.enemies);
        if (!t.mirror) this.emit('shot', t, target, t.type);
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
        if (!t.mirror) this.emit('bite', t, target);
        this.strike(target, t.mirror ? target.hp * t.bite : target.life, t.type, t.record);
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
    }
    move(e, dt) {
      if (e.life <= 0) return;
      // Interpolate the last two completed poses without predicting through
      // a turn, speed change or live reroute. Combat still uses x/y directly.
      e.prevX = e.x;
      e.prevY = e.y;
      e.prevTraveled = e.traveled;
      if (e.hit > 0) e.hit -= dt;
      e.age += dt;
      // Pollen slows expiry, never movement or poison damage per real second.
      const stretch = e.poisonTime || e.slowTime ? 1 + (this.flowerAt(e)?.linger || 0) : 1;
      if (e.poisonTime > 0) {
        this.strike(e, e.venom * Math.min(dt, e.poisonTime * stretch), 5, e.poisonRecord);
        e.poisonTime = Math.max(0, e.poisonTime - dt / stretch);
        if (e.life <= 0) return;
      }
      const previous = Math.floor(e.walked);
      const slowed = Math.min(dt, e.slowTime * stretch);
      if (e.decoy) {
        if (e.age >= 2) e.life = 0;
        return;
      }
      const pace = enemy.pace(this, e, dt);
      // A ring never refreshes a stronger Frost or Snare timer.
      const curse = this.garden?.fx.get(e, 'cursed');
      const chill = curse?.slow || 0;
      if (slowed && pace && e.slowRecord && e.slow >= chill) e.slowRecord.chill += slowed;
      const delay = slowed * Math.max(e.slow, chill) + (dt - slowed) * chill;
      if (curse?.record && pace) curse.record.chill += delay - slowed * e.slow;
      const stepLength = pace * e.speed * (dt - delay);
      const advance = this.garden ? this.garden.fx.travel(e, stepLength) : stepLength;
      const from = Math.round(e.walked);
      e.walked += advance;
      e.traveled += advance;
      const to = Math.min(Math.round(e.walked), e.path.length - 1);
      this.statistics.visited.add(e.path[to]);
      e.slowTime = Math.max(0, e.slowTime - dt / stretch);
      if (e.slowTime <= 0) e.slow = 0;
      e.left = e.path.length - 1 - e.walked;
      if (e.left <= 0) {
        if (this.garden) {
          e.walked = e.path.length - 1;
          Object.assign(e, position(this.map.gate));
          this.garden.fx.moved(e, advance + e.left);
          if (e.life <= 0) return;
        }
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
      // Leave old magic before thorns or a movement effect can trigger a kill.
      if (this.garden?.spirits) this.garden.fx.enter(e, this.garden.spirits.owner(e));
      // Crossing the boundary triggers thorns once, even on a diagonal tile
      // or in reverse. A pause, a stop or a reroute in place never retriggers.
      if (from !== to && this.thorns.size) {
        const direction = Math.sign(to - from);
        for (let n = from; n !== to; n += direction) {
          this.enterTile(e, e.path[n + direction]);
          if (e.life <= 0) return;
        }
      }
      this.garden?.moved(e, advance);
      if (e.life <= 0) return;
      if (i > previous) {
        const bend = a - e.path[i - 1] !== b - a;
        if (bend) this.garden?.turn(e, a);
        enemy.arrive(this, e, i, bend);
      }
      if (e.key === 'F' && !e.hatched && e.traveled >= e.left) enemy.hatch(this, e);
      e.facing = (b - a) * (advance < 0 ? -1 : 1);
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
        this.garden?.finish();
        this.statistics.finish(this);
        return;
      }
      for (const s of this.shells) {
        s.delay -= step;
        if (s.delay <= 0) this.blast(s, s);
      }
      this.shells = this.shells.filter((s) => s.delay > 0);
      this.garden?.tick(step);
      for (const t of this.plants.values()) this.fire(t, step);
      if (this.garden) for (const t of this.garden.mirrors.values()) this.fire(t, step);
      this.enemies = this.enemies.filter((e) => e.life > 0);
      if (this.spawned === queue.length && !this.enemies.some((e) => !e.decoy)) {
        this.enemies.length = 0;
        this.silk.clear();
        this.garden?.finish();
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
  typeof module !== 'undefined' ? require('./statistics.js') : Statistics,
  typeof module !== 'undefined' ? require('./effects.js') : Effects,
  typeof module !== 'undefined' ? require('./campaign-modes.js') : CampaignModes
);
if (typeof module !== 'undefined') module.exports = Thornkeep;
