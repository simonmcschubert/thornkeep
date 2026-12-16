// A placement keeps its identity through upgrades and undo. Reusing its tile starts a new history.
const Statistics = ((data) => {
  const { towers, x, y, width, height, branchInfo, countLabel } = data;
  const counters = ['damage', 'kills', 'targets', 'chill', 'assisted', 'investment'];
  const empty = () => ({ damage: 0, kills: 0, targets: 0, chill: 0, assisted: 0, investment: 0 });
  function add(total, row) {
    for (const key of counters) total[key] += row[key];
    total.value = total.damage / total.investment;
  }
  class Ledger {
    constructor() {
      this.serial = 0;
      this.wave = 0;
      this.last = [];
      this.totals = new Map();
    }
    track(t) {
      t.record = empty();
    }
    start(plants) {
      this.visited = new Set();
      for (const t of plants.values()) this.track(t);
    }
    finish(run) {
      this.wave++;
      this.lost = run.phase === 'lost';
      this.paths = run.paths;
      this.reached = this.visited;
      this.last = [];
      for (const t of run.plants.values()) {
        const { serial, id, type, level, branch, spent, range, record } = t;
        const info = { serial, id, type, level, branch, spent, range };
        record.investment = spent;
        record.value = record.damage / spent;
        let total = this.totals.get(serial);
        if (!total) {
          total = Object.assign(empty(), { first: this.wave, history: [] });
          this.totals.set(serial, total);
        }
        Object.assign(total, info, { last: this.wave });
        add(total, record);
        total.history.push(record.damage);
        this.last.push(Object.assign(record, info));
      }
    }
  }
  const metrics = ['damage', 'kills', 'value'];
  const labels = ['Damage', 'Kills', 'Damage / gold'];
  const number = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const format = (r, key) => (key === 'value' ? r.value.toFixed(1) : number(r[key]));
  // Use the same orientation as the board, including for adjacent placements.
  function position(r) {
    return { left: (x(r.id) + 0.5) / width, top: (y(r.id) + 0.5) / height };
  }
  function region(r) {
    const { left, top } = position(r);
    const across = ['left', 'center', 'right'][Math.floor(left * 3)];
    if (top < 1 / 3) return 'Top ' + across;
    if (top > 2 / 3) return 'Bottom ' + across;
    return across === 'center' ? 'Center' : 'Middle ' + across;
  }
  function covers(r, id) {
    return r.type === 4
      ? data.surrounding[r.id].includes(id)
      : Math.hypot(x(id) - x(r.id), y(id) - y(r.id)) <= r.range;
  }
  function groupOf(members) {
    const group = Object.assign(empty(), { type: members[0].type, spent: 0, members });
    for (const r of members) {
      add(group, r);
      group.spent += r.spent;
    }
    return group;
  }
  function best(list, key) {
    return list.reduce((leader, r) => (r[key] > (leader?.[key] || 0) ? r : leader), undefined);
  }

  class Report {
    constructor(run, pinned) {
      this.book = run.statistics;
      this.map = false;
      this.grouped = false;
      this.all = false;
      this.metric = 'damage';
      this.desc = true;
      this.open = -1;
      const placements = this.book.last.filter((r) => r.type);
      this.select(this.book.last.find((r) => r.serial === pinned) || best(placements, 'damage') || placements[0]);
      this.update();
    }
    select(row) {
      this.serial = row?.serial;
      this.inspect = this.book.totals.get(this.serial)?.last;
      if (row) this.open = row.type;
    }
    update() {
      const list = this.all ? Array.from(this.book.totals.values()) : this.book.last;
      this.selected = list.find((r) => r.serial === this.serial);
      this.total = this.book.totals.get(this.serial);
      const compare = (a, b) => (a[this.metric] - b[this.metric]) * (this.desc ? -1 : 1)
        || a.type - b.type || a.serial - b.serial;
      const placements = list.filter((r) => r.type).sort(compare);
      const buds = list.filter((r) => !r.type).sort(compare);
      this.byType = new Map();
      for (const row of placements) {
        if (!this.byType.has(row.type)) this.byType.set(row.type, []);
        this.byType.get(row.type).push(row);
      }
      const ranked = this.grouped
        ? Array.from(this.byType.values(), (members) => members.length > 1 ? groupOf(members) : members[0]).sort(compare)
        : placements;
      this.rows = [];
      this.expanded = undefined;
      for (const row of ranked) {
        this.rows.push(row);
        if (row.members && row.type === this.open) {
          this.expanded = row;
          this.rows.push(...row.members);
        }
      }
      // A wall of Buds must never set the scale for individual towers.
      this.max = Math.max(1, ...this.rows.map((r) => r[this.metric]));
      this.budMax = Math.max(1, ...buds.map((r) => r[this.metric]));
      if (buds.length) {
        const group = groupOf(buds);
        this.rows.push(group);
        if (this.open === 0) {
          this.expanded = group;
          this.rows.push(...buds);
        }
      }
      this.comparePlacements(placements);

      // The map is the latest finished layout. An older placement is shown only when inspected.
      const places = new Map();
      for (const r of list) if (!this.retired(r)) places.set(r.id, r);
      if (this.selected) places.set(this.selected.id, this.selected);
      this.places = Array.from(places.values());
      this.peak = Math.max(0, ...this.places.map((r) => r[this.metric]));
    }
    barWidth(r) {
      return r[this.metric] / (r.type ? this.max : this.budMax);
    }
    comparePlacements(placements) {
      this.highlights = [];
      const highlight = (label, key) => {
        const row = best(placements, key);
        if (row) this.highlights.push({ label, row, value: format(row, key) });
      };
      highlight('Most damage', 'damage');
      highlight('Best damage / gold', 'value');
      const idle = placements.filter((r) => this.idle(r));
      if (idle.length) {
        const next = idle[(idle.indexOf(this.selected) + 1) % idle.length];
        this.highlights.push({
          label: countLabel(idle.length, 'tower') + ' with no targets',
          row: next,
          value: '→',
          idle: true,
        });
      } else highlight('Most kills', 'kills');
    }
    retired(r) {
      return this.all && r.last < this.book.wave;
    }
    idle(r) {
      return !!r.type && !r.members && !this.retired(r) && !r.targets && !r.damage && !r.chill;
    }
    canPin(run) {
      const r = this.selected;
      return !!r && !run.planner.mode && run.plants.get(r.id)?.serial === r.serial;
    }
    get period() {
      return 'Last wave · ' + this.book.wave + (this.book.lost ? ' (lost)' : '');
    }
    get note() {
      return this.all
        ? 'Map from wave ' + this.book.wave + '. Damage per gold uses each tower’s cost summed across its waves, including time as a Bud.'
        : 'Gold dots show where enemies reached. Shading shows range. Gold spent includes the Bud and all upgrades.';
    }
    order(key) {
      this.desc = this.metric !== key || !this.desc;
      this.metric = key;
      this.update();
    }
    switchTo(all, map, grouped = this.grouped) {
      if (grouped && !this.grouped && !this.map) {
        this.open = -1;
        this.select();
      } else if (!all && this.total && this.total.last < this.book.wave) this.select();
      this.map = map;
      this.all = all;
      this.grouped = grouped;
      this.update();
    }
    choose(row) {
      if (row.members) {
        this.open = this.open === row.type ? -1 : row.type;
        this.select(this.open === row.type ? row.members[0] : undefined);
      } else this.select(row);
      this.update();
    }
    heading(r, compact = false) {
      if (r.members) return (this.open === r.type ? '− ' : '+ ') + towers[r.type].name + ' × ' + r.members.length;
      const path = r.branch ? ' · ' + branchInfo(r)[0] : '';
      return towers[r.type].name + path + (r.type ? (compact ? ' · L' : ' · Lv ') + (r.level + 1) : '');
    }
    subtitle(r) {
      if (r.members) {
        const first = r.members[0], last = r.members[r.members.length - 1];
        const [lo, hi] = this.desc ? [last, first] : [first, last];
        const low = format(lo, this.metric), high = format(hi, this.metric);
        return (low === high ? low : low + '–' + high) + ' each';
      }
      const parts = [region(r)];
      if (this.retired(r)) parts.push('Sold after wave ' + r.last);
      else if (!r.targets && !r.damage) parts.push('No targets');
      else if (r.chill) parts.push(r.chill.toFixed(1) + 's slowed');
      else if (r.assisted) parts.push(number(r.assisted) + ' from pollen');
      else parts.push(r.targets + ' in range');
      return parts.join(' · ');
    }
    context(r) {
      const parts = [];
      if (this.retired(r)) parts.push('Sold after wave ' + r.last);
      if (this.all) parts.push(countLabel(r.last - r.first + 1, 'wave'));
      parts.push(r.targets ? countLabel(r.targets, 'enemy', 'enemies') + ' in range' : 'No enemies to attack');
      if (r.type === 6 || r.chill) parts.push(r.chill.toFixed(1) + 's slowed');
      if (r.type === 8 || r.assisted) parts.push(number(r.assisted) + ' from pollen');
      return parts.join(' · ');
    }
    get advice() {
      const r = this.selected;
      if (this.retired(r)) return 'The marker shows this tower’s old position on the latest layout.';
      if (!r.type) return 'Buds can lengthen the path even when they deal no damage.';
      if (this.idle(r)) {
        if (r.type === 11) return 'Flytraps only eat mites and runners. Check the wave forecast before upgrading.';
        if (!this.book.paths.some((path) => path.some((id) => covers(r, id))))
          return 'No path tiles in range on this layout. Try a bend with several tiles in reach.';
        for (const id of this.book.reached) {
          if (covers(r, id)) return 'Check the next wave before upgrading. Gold dots mark tiles reached last wave.';
        }
        return 'No gold dots in range last wave. Try upgrading a tower closer to where enemies passed.';
      }
      if (r.type === 6) return 'Place a Mortar within reach of the same stretch to hit slowed enemies.';
      if (r.type === 8 && !r.assisted) return 'Cover a stretch where other towers land hits to add pollen damage.';
      if (r.type === 3 && !r.damage) return 'Try Frost on the same stretch to keep enemies inside the blast.';
      const peers = this.byType.get(r.type);
      const leader = best(peers, 'value');
      if (peers.length > 1 && leader) {
        if (r.value === leader.value) return 'Best damage per gold among ' + peers.length + ' ' + towers[r.type].name + ' towers.';
        return 'Best ' + towers[r.type].name + ' averaged ' + format(leader, 'value') + ' damage per gold. Compare their range and level.';
      }
      return branchInfo(r)[1];
    }
    highlightLocation(row) {
      return region(row) + (this.retired(row) ? ' · Sold' : '');
    }
    get contribution() {
      const r = this.selected;
      return number(r.damage) + ' damage · ' + countLabel(r.kills, 'kill') + ' · ' + format(r, 'value') + ' per gold';
    }
    description() {
      const r = this.selected;
      return region(r) + ' · Column ' + (x(r.id) + 1) + ', row ' + (y(r.id) + 1) + ' · ' + r.spent + ' gold';
    }
    get historyLabel() {
      return (
        'Wave ' +
        this.inspect +
        ' · ' +
        number(this.total.history[this.inspect - this.total.first]) +
        ' damage'
      );
    }
  }
  return { Ledger, Report, metrics, labels, number, format, position, region, covers };
})(typeof module !== 'undefined' ? require('./campaign.js') : Campaign);
if (typeof module !== 'undefined') module.exports = Statistics;
