// A blueprint is a draft for this run. Only paid plants affect live routes.
const Planner = ((data) => {
  const { x, y, cell, towers, stats, surrounding, countLabel } = data;
  const distance = (a, b) => Math.hypot(x(a) - x(b), y(a) - y(b));
  const round = (n) => Math.round(n * 10) / 10;
  const steps = (paths) =>
    paths.map((p, i) => String.fromCharCode(65 + i) + ' ' + (p.length - 1)).join('  ·  ');

  // Intersect each straight step with the circle. An exit between two tile
  // centers breaks a Focus lock even when the path returns a moment later.
  function coverage(path, id, range) {
    let length = 0,
      longest = 0,
      last = -1,
      start = 0,
      passes = 0;
    for (let i = 0; i < path.length - 1; i++) {
      const a = path[i],
        b = path[i + 1];
      const dx = x(b) - x(a),
        dy = y(b) - y(a);
      const u = x(id) - x(a),
        v = y(id) - y(a);
      const h2 = range * range - (u * dy - v * dx) ** 2;
      if (h2 <= 0) continue;
      const along = u * dx + v * dy;
      const enter = i + Math.max(0, along - Math.sqrt(h2));
      const exit = i + Math.min(1, along + Math.sqrt(h2));
      if (exit <= enter) continue;
      if (last !== enter) {
        start = enter;
        passes++;
      }
      length += exit - enter;
      longest = Math.max(longest, exit - start);
      last = exit;
    }
    return { length, longest, passes };
  }

  // Geometric estimates for the fastest incoming species, never a combat prediction.
  function estimate(g, id, t, paths, planned) {
    const type = t.type;
    const unit = g.wave.roster.reduce((a, b) => (a.speed >= b.speed ? a : b));
    const speed = unit.speed;
    const tiles = Array.from(new Set([].concat(...paths)));
    const near = tiles.filter((p) => (t.thorns ? surrounding[id].includes(p) : distance(p, id) <= t.range));
    const lanes = paths.map((p) => coverage(p, id, t.range));
    const length = lanes.reduce((sum, lane) => sum + lane.length, 0) / lanes.length;
    const time = length / speed;
    const passes = Math.max(...lanes.map((l) => l.passes));
    const visits = 'up to ' + countLabel(passes, 'pass', 'passes');
    let score = time,
      label = round(time) + 's in range on average · ' + visits;
    let point,
      marks = near,
      extra = [];
    switch (type) {
      case 2: {
        score = Math.max(...lanes.map((l) => l.longest)) / speed;
        label = round(score) + 's longest lock · full charge at 3s';
        break;
      }
      case 3: {
        // Aiming at the middle of the covered stretch shows the marked ground.
        point = near[Math.floor(near.length / 2)];
        const drift = t.delay * speed;
        const slow = Array.from(g.plants.values()).some(
          (p) => p.slow && point !== undefined && distance(point, p.id) <= p.range
        );
        score *= (slow ? 1.3 : 1) * Math.min(1, t.blast / drift);
        label =
          countLabel(round(drift), 'tile') + ' before impact · radius ' + t.blast + (slow ? ' · Frost nearby' : '');
        break;
      }
      case 4: {
        const hits = paths.map((path) => path.filter((p) => near.includes(p)).length);
        score = hits.reduce((sum, n) => sum + n, 0) / paths.length;
        label = 'Thorn hits per path · ' + hits.join(' / ');
        break;
      }
      case 5:
        score += passes * t.duration;
        label = countLabel(round(t.duration * speed), 'tile') + ' while poisoned · ' + visits;
        break;
      case 6: {
        const mortars = Array.from(g.plants.values()).filter((p) => p.type === 3);
        const trail = Math.floor(t.duration * speed * (1 - t.slow * (1 - (unit.resist[6] || 0))));
        for (const path of paths) {
          let left = 0;
          for (const p of path) {
            if (near.includes(p)) left = trail;
            else if (left-- > 0 && !extra.includes(p)) extra.push(p);
          }
        }
        const shared = near
          .concat(extra)
          .filter((p) => mortars.some((m) => distance(m.id, p) <= m.range)).length;
        score += shared / speed;
        label = round(time) + 's in range · ' + countLabel(shared, 'tile') + ' shared with Mortar';
        break;
      }
      case 7: {
        const allies = Array.from(g.plants.values()).filter(
          (p) => p.id !== id && p.damage && near.some((at) => distance(p.id, at) <= p.range)
        );
        score *= 1 + allies.length;
        label = countLabel(allies.length, 'other tower') + ' in range of the same path';
        break;
      }
      case 8: {
        const plants = Array.from(g.plants.values());
        const allies = plants.filter((p) => p.id !== id && p.damage && !p.pollen);
        const flowers = plants.filter((p) => p.pollen >= t.pollen);
        for (const n of planned) if (n !== id) allies.push({ id: n, range: stats(0).range });
        const fresh = near.filter((at) => !flowers.some((p) => distance(p.id, at) <= p.range));
        let shared = 0;
        for (const ally of allies) {
          const overlap = fresh.filter((at) =>
            ally.thorns ? surrounding[ally.id].includes(at) : distance(ally.id, at) <= ally.range
          );
          if (overlap.length) shared++;
          score += (overlap.length / speed) * t.pollen;
        }
        const attackers = shared === 1 ? '1 attacker covers' : shared + ' attackers cover';
        label = countLabel(fresh.length, 'new pollen tile') + ' · ' + attackers + ' this stretch';
        break;
      }
      case 9:
        score = paths.reduce(
          (sum, p) => sum + p.filter((n, i) => i >= p.length / 2 && near.includes(n)).length,
          0
        );
        label = countLabel(score, 'tile') + ' in the second half of the path';
        break;
      case 10: {
        extra = tiles.filter((p) => !near.includes(p) && near.some((q) => distance(p, q) <= t.jumpRange));
        score += extra.length / speed;
        label = countLabel(extra.length, 'extra tile') + ' within one jump';
        break;
      }
      case 11: {
        const prey = g.wave.roster.reduce((n, p) => n + (p.key === 'a' || p.key === 'r' ? p.size : 0), 0);
        score = prey ? time : 0;
        label = countLabel(prey, 'enemy', 'enemies') + ' to swallow · ' + t.digest + 's to digest';
        break;
      }
      case 12:
        score = tiles.reduce((sum, p) => sum + distance(id, p), 0) / tiles.length;
        label = '+' + Math.round(score * t.perTile * 100) + '% average damage from distance';
        break;
    }
    if (!near.length) label = 'No path in range';
    return { score, label, point, marks, extra };
  }

  return class Planner {
    constructor(run, routes) {
      this.run = run;
      this.routes = routes;
      this.cells = new Set();
      this.mode = '';
      this.type = run.forms[0];
    }
    reset() {
      this.heat = null;
      this.last = -1;
      this.occupied = new Set(this.run.plants.keys());
      for (const id of this.cells) this.occupied.add(id);
      this.paths = this.cells.size ? this.routes(this.run.map, this.occupied) : this.run.paths;
    }
    open(mode) {
      if (this.run.phase !== 'plan') return;
      this.mode = mode;
      this.reset();
    }
    get cost() {
      return this.cells.size * towers[0].cost;
    }
    get count() {
      return this.paths ? Math.min(this.cells.size, Math.floor(this.run.gold / towers[0].cost)) : 0;
    }
    get summary() {
      return this.paths ? steps(this.paths) + ' steps' : 'Path blocked · erase a Bud';
    }
    clear() {
      if (this.run.phase !== 'plan' || !this.cells.size) return;
      this.run.remember();
      this.cells.clear();
      this.reset();
    }
    // A drag is one undo step. Fill gaps between pointer events even on a small window.
    draw(id, first) {
      const g = this.run;
      if (first) this.last = -1;
      if (this.mode !== 'draw' || g.phase !== 'plan' || !g.map.build.includes(id)) return;
      if (first) {
        this.last = id;
        this.erase = this.cells.has(id);
        this.saved = false;
      } else if (this.last === -1 || this.last === id) return;
      let c = x(this.last),
        r = y(this.last);
      this.last = id;
      let error = '';
      do {
        if (c !== x(id)) c += Math.sign(x(id) - c);
        else if (r !== y(id)) r += Math.sign(y(id) - r);
        const at = cell(c, r);
        if (!g.previews.has(at) || this.cells.has(at) !== this.erase) continue;
        if (!this.erase && !this.routes(g.map, this.occupied, at)) {
          error = 'Keep a path open from every entrance';
          continue;
        }
        if (!this.saved) g.remember();
        this.saved = true;
        for (const set of [this.cells, this.occupied]) {
          if (this.erase) set.delete(at);
          else set.add(at);
        }
      } while (c !== x(id) || r !== y(id));
      this.paths = this.routes(g.map, this.occupied);
      this.heat = null;
      return error;
    }
    build() {
      if (this.run.phase !== 'plan' || !this.count) return;
      const ids = Array.from(this.cells).slice(0, this.count);
      this.run.remember();
      for (const id of ids) this.run.addBud(id);
      this.run.refreshPaths();
    }
    cycle(delta) {
      const forms = this.run.forms;
      this.type = forms[(forms.indexOf(this.type) + delta + forms.length) % forms.length];
      this.heat = null;
    }
    preview(id, t) {
      return estimate(this.run, id, t, this.run.paths, new Set());
    }
    heatmap() {
      if (this.heat) return this.heat;
      const g = this.run,
        entries = new Map();
      const t = Object.assign({ type: this.type }, stats(this.type));
      let max = 0;
      if (this.paths) {
        const lane = new Set([].concat(...this.paths));
        for (const id of g.map.build) {
          if (g.plants.get(id)?.type) continue;
          const paths = lane.has(id) ? this.routes(g.map, this.occupied, id) : this.paths;
          if (!paths) continue;
          const info = estimate(g, id, t, paths, this.cells);
          entries.set(id, Object.assign(info, { paths }));
          max = Math.max(max, info.score);
        }
      }
      this.heat = { entries, max, t };
      return this.heat;
    }
  };
})(typeof module !== 'undefined' ? require('./campaign.js') : Campaign);
if (typeof module !== 'undefined') module.exports = Planner;
