// Both clients use the same targeting and purchase rules. Form ids start at one.
class TowerControls {
  constructor(run, grow, sold, notify) {
    this.run = run;
    this.grow = grow;
    this.sold = sold;
    this.notify = notify;
    this.select(-1);
  }
  select(id, locked = true) {
    this.selected = id;
    this.locked = id !== -1 && locked;
    this.view = '';
    this.preview = this.armed = 0;
  }
  back() {
    this.select(this.picking ? this.selected : -1, this.locked);
  }
  get picking() {
    return this.view === 'choices' || this.view === 'branch';
  }
  get tower() {
    return this.run.plants.get(this.selected);
  }
  get choices() {
    return this.tower.type ? this.run.garden.partners(this.tower) : this.run.forms;
  }
  get previewHint() {
    const cost = Thornkeep.towers[this.preview].cost;
    if (!this.tower.type && this.run.gold < cost) return 'Need ' + (cost - this.run.gold) + ' more gold';
    if (!this.armed) return 'Enter to confirm';
    return 'Press ' + TowerControls.keys[this.preview - 1].toUpperCase() + ' again or Enter to confirm';
  }
  // An upgrade made on hover can show its new stats without pinning the tower.
  aim(id) {
    if (this.tower && !this.locked && !this.picking && id >= 0 && id !== this.selected) this.select(-1);
  }
  place(id, click = false) {
    if (this.run.plants.has(id)) this.select(click && this.locked && this.selected === id ? -1 : id);
    else if (click && this.tower) this.select(-1);
    else {
      const placement = this.run.placement(id);
      if (placement?.error) this.notify(placement.error);
      else if (placement && this.run.plant(id)) {
        this.select(-1);
        this.grow(id);
      }
    }
  }
  previewChoice(id) {
    this.armed = 0;
    this.preview = id;
  }
  buy(id, branch) {
    const t = this.tower;
    if (!t) return;
    const graft = t.type && this.view === 'choices';
    if (!graft && t.type && !t.level && !branch) {
      if (this.run.price(t.id, id) <= this.run.gold) this.view = 'branch';
      return;
    }
    if (graft ? this.run.graft(t.id, id) : this.run.upgrade(t.id, id, branch)) {
      if (this.picking) this.back();
      this.grow(t.id);
    }
  }
  key(key, hover) {
    const planner = this.run.planner;
    if (this.run.phase === 'plan' && (key === 'p' || key === 'h')) {
      const next = key === 'p' ? 'draw' : 'heat';
      this.select(-1);
      planner.open(planner.mode === next ? '' : next);
      return true;
    }
    if (planner.mode) {
      if (planner.mode === 'heat' && (key === 'left' || key === 'right'))
        planner.cycle(key === 'left' ? -1 : 1);
      else if (planner.mode === 'draw' && key === 'e') {
        const error = planner.draw(hover, true);
        if (error) this.notify(error);
      } else if (planner.mode === 'draw' && key === 'b') planner.build();
      else return false;
      return true;
    }
    if (this.view === 'branch') {
      if (key === 'a' || key === 'b') this.buy(this.tower.type, key === 'a' ? 1 : 2);
      return ['a', 'b', 'r', 'u'].includes(key);
    }
    if (this.view === 'choices') {
      const id = key.length === 1 ? TowerControls.keys.indexOf(key) + 1 : 0;
      if (key === 'enter') {
        if (this.preview) this.buy(this.preview);
      } else if (!id) return false;
      else if (this.choices.includes(id)) {
        if (this.armed === id) this.buy(id);
        else this.armed = this.preview = id;
      }
      if (this.view !== 'choices') this.aim(hover);
      return true;
    }
    if (key === 'e') {
      this.place(hover);
      return true;
    }
    const t = this.tower || this.run.plants.get(hover);
    if (!t) return false;
    if (key === 'r' || key === 'u') {
      if (!this.tower) this.select(t.id, false);
      if (t.type) this.buy(t.type);
      else this.view = 'choices';
    } else if (key === 'g' && this.run.garden?.partners(t).length) {
      this.select(t.id, this.locked);
      this.view = 'choices';
    } else if (key === 'd') {
      const details = this.view === 'details';
      this.select(t.id, this.locked);
      if (!details) this.view = 'details';
    } else if (key === 'x' && this.run.sell(t.id)) {
      this.select(-1);
      this.sold();
    } else return false;
    return true;
  }
}
TowerControls.keys = '1234qwerasdf';
