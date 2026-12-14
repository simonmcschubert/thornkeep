// A placement keeps its identity through upgrades and undo. Reusing its tile starts a new history.
const Statistics = ((data) => {
  const { towers, x, y, branchInfo } = data;
  const counters = ['damage', 'kills', 'targets', 'chill', 'boost', 'investment'];
  const empty = () => ({ damage: 0, kills: 0, targets: 0, chill: 0, boost: 0, investment: 0 });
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
      if (t.extra) t.extra.record = t.record;
      if (t.aura) t.aura.record = t.record;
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
        const { serial, id, type, level, branch, graft, spent, range, record } = t;
        const info = { serial, id, type, level, branch, graft, spent, range };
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
  const labels = ['Damage', 'Kills', 'Dmg / gold'];
  const tile = (r) => String.fromCharCode(65 + x(r.id)) + y(r.id);
  const number = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const format = (r, key) => (key === 'value' ? r.value.toFixed(1) : number(r[key]));
  const name = (r) => towers[r.type].name + ' ' + tile(r);
  const pageSize = 7;

  // Both clients use the same ordering, comparisons and selection across views.
  class Report {
    constructor(run, pinned) {
      this.book = run.statistics;
      this.map = false;
      this.all = false;
      this.metric = 'damage';
      this.desc = true;
      this.open = -1;
      this.select(this.book.last.find((r) => r.serial === pinned)?.serial);
      this.update();
    }
    select(serial) {
      this.serial = serial;
      const total = this.book.totals.get(serial);
      this.inspect = total?.last;
      if (total) this.open = total.type;
    }
    update() {
      const byType = new Map();
      const list = this.all ? Array.from(this.book.totals.values()) : this.book.last;
      this.selected = list.find((r) => r.serial === this.serial);
      this.total = this.book.totals.get(this.serial);
      const compare = (a, b) => (a[this.metric] - b[this.metric]) * (this.desc ? -1 : 1);
      for (const row of list) {
        if (!byType.has(row.type)) byType.set(row.type, []);
        byType.get(row.type).push(row);
      }
      const groups = [];
      for (const [type, members] of byType) {
        if (members.length === 1) groups.push(members[0]);
        else {
          const group = Object.assign(empty(), { type, spent: 0, members: members.sort(compare) });
          for (const r of members) {
            add(group, r);
            group.spent += r.spent;
          }
          groups.push(group);
        }
      }
      this.rows = [];
      for (const group of groups.sort(compare)) {
        this.rows.push(group);
        if (group.members && group.type === this.open) this.rows.push(...group.members);
      }
      this.pages = Math.ceil(this.rows.length / pageSize);
      this.max = Math.max(1, ...this.rows.map((r) => r[this.metric]));
      this.expanded = groups.find((r) => r.members && r.type === this.open);
      const index = this.rows.indexOf(this.selected);
      this.page = index < 0 ? 0 : Math.floor(index / pageSize);
      // The map is the latest finished layout. An older placement is shown only when inspected.
      const places = new Map();
      for (const r of list) if (!this.retired(r)) places.set(r.id, r);
      if (this.selected) places.set(this.selected.id, this.selected);
      this.places = Array.from(places.values());
      this.peak = Math.max(0, ...this.places.map((r) => r[this.metric]));
    }
    retired(r) {
      return this.all && r.last < this.book.wave;
    }
    get visible() {
      return this.rows.slice(this.page * pageSize, (this.page + 1) * pageSize);
    }
    get period() {
      return 'Last wave · ' + this.book.wave + (this.book.lost ? ' (lost)' : '');
    }
    get note() {
      return this.all
        ? 'Totals include the Bud stage. Damage per gold uses the sum of each wave’s invested gold.'
        : 'Damage counts health removed. Gold includes the Bud and upgrades at wave end.';
    }
    order(key) {
      this.desc = this.metric !== key || !this.desc;
      this.metric = key;
      this.update();
    }
    switchTo(all, map) {
      this.map = map;
      this.all = all;
      if (!all && this.total && this.total.last < this.book.wave) this.select();
      this.update();
    }
    choose(row) {
      if (row.members) {
        this.open = this.open === row.type ? -1 : row.type;
        this.select();
        this.update();
        const index = this.rows.findIndex((r) => r.type === row.type);
        this.page = Math.floor((index + (this.expanded ? 1 : 0)) / pageSize);
      } else {
        this.select(row.serial);
        this.update();
      }
    }
    heading(r) {
      return r.members
        ? (this.open === r.type ? '− ' : '+ ') + towers[r.type].name + ' × ' + r.members.length
        : name(r) + (r.type ? ' · L' + (r.level + 1) : '');
    }
    context(r) {
      const parts = [];
      if (r.members) {
        const a = r.members[0],
          b = r.members[r.members.length - 1];
        const lo = this.desc ? b : a,
          hi = this.desc ? a : b;
        parts.push(format(lo, this.metric) + '–' + format(hi, this.metric) + ' each');
      } else {
        if (this.retired(r)) parts.push('Sold after wave ' + r.last);
        if (this.all) parts.push(r.first === r.last ? '1 wave' : r.last - r.first + 1 + ' waves');
        if (r.type !== 8 || r.targets) parts.push(r.targets ? r.targets + ' in range' : 'No targets');
      }
      if (r.type === 6 || r.chill) parts.push(r.chill.toFixed(1) + 's slowed');
      if (r.type === 8 || r.boost) parts.push(r.boost.toFixed(1) + 's cooldown saved');
      return parts.join(' · ');
    }
    description() {
      const r = this.selected;
      return (
        this.heading(r) +
        (r.branch ? ' · ' + branchInfo(r)[0] : '') +
        (r.graft ? ' + ' + towers[r.graft].name : '') +
        ' · ' +
        r.spent +
        ' gold'
      );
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
  return { Ledger, Report, metrics, labels, number, format, tile };
})(typeof module !== 'undefined' ? require('./campaign.js') : Campaign);
if (typeof module !== 'undefined') module.exports = Statistics;
