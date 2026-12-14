// One short visit at most. The circle is fixed in world space and never occupies a tile.
const Spirits = (({ width, height, countLabel }) => {
  const list = [
    [
      'Grave Robber',
      'Steals effects',
      'Steals effects for 2s and gives them to the nearby enemy with the least health. That enemy explodes if killed within 5s.',
    ],
    [
      'Dream Bat',
      'Slows towers',
      'Nearby towers attack 40% slower for 3s. When the bat wakes, nearby enemies move back.',
    ],
    ['Hungry Mushroom', '3 kills unleash poison', 'Releases poison after three nearby enemies die.'],
    ['Moon Weaver', 'Links enemies', 'When a linked enemy takes damage, the nearest linked enemy also takes 30% of that damage.'],
  ].map(([title, label, info], i) => ({ title, label, info, sprite: 56 + i }));
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const radius = 2.25;
  class Visits {
    start(draw) {
      this.previous = this.location;
      this.location = null;
      this.visitor = null;
      this.draw = draw;
      this.at = draw(5) ? 0.8 + draw(18) / 10 : Infinity;
      this.kind = draw(list.length);
      this.result = 'No spirit this wave';
      this.affected = new Set();
      this.food = 0;
      this.stolen = new Map();
      this.record = { damage: 0, kills: 0, chill: 0 };
    }
    arrive(run) {
      const plants = [...run.plants.values()].filter((t) => this.kind !== 1 || !t.thorns);
      if (!plants.length) return;
      // Long-range plants can fight on the entrance trail. Keep the circle on the board.
      const spots = [];
      for (const e of run.enemies) {
        if (e.decoy || e.life <= 0) continue;
        const spot = { x: Math.max(0, Math.min(e.x, width - 1)), y: Math.max(0, Math.min(e.y, height - 1)) };
        const gap = this.kind === 1 ? 2 * radius : radius;
        if (this.previous && distance(this.previous, spot) <= gap) continue;
        if (plants.some((t) => distance(e, t) <= t.range && (this.kind !== 1 || distance(spot, t) <= radius)))
          spots.push(spot);
      }
      if (!spots.length) return;
      const spot = spots[this.draw(spots.length)];
      const starts = run.elapsed + 1.5;
      this.visitor = Object.assign(
        { x: spot.x, y: spot.y, radius, arrived: run.elapsed, starts, ends: starts + 3, warning: true },
        list[this.kind]
      );
      this.result = 'Wave ended before the visit';
      this.location = spot;
      this.at = Infinity;
    }
    inside(t) {
      return this.visitor && !this.visitor.warning && distance(t, this.visitor) <= radius;
    }
    slows(t) {
      return this.kind === 1 && this.inside(t);
    }
    death(e) {
      if (this.kind === 2 && this.inside(e)) this.food++;
    }
    tick(garden) {
      const { run, fx } = garden;
      if (run.elapsed >= this.at) this.arrive(run);
      const v = this.visitor;
      if (!v || run.elapsed < v.starts) return;
      v.warning = false;
      const nearby = run.enemies.filter((e) => !e.decoy && e.life > 0 && this.inside(e));
      const done = run.elapsed >= v.ends;
      if (this.kind === 0) {
        if (run.elapsed < v.starts + 2) {
          for (const e of nearby) fx.steal(e, this.stolen);
          this.result = countLabel(this.stolen.size, 'effect') + ' stolen';
        } else if (!v.released && nearby.length) {
          const target = nearby.reduce((a, b) => (a.life <= b.life ? a : b));
          for (const [id, effect] of this.stolen) fx.apply(target, id, effect);
          fx.apply(target, 'volatile', {
            duration: 5,
            radius: 2,
            damage: garden.power * 0.65,
            record: this.record,
          });
          v.released = true;
          v.label = 'Explodes on death';
          this.result = this.stolen.size + ' returned · 1 can explode';
        }
      } else if (this.kind === 1) {
        for (const t of run.plants.values()) if (!t.thorns && this.inside(t)) this.affected.add(t.id);
        this.result = countLabel(this.affected.size, 'tower') + ' slowed';
        if (done) {
          const count = nearby.filter((e) => fx.apply(e, 'frightened')).length;
          this.result += ' · ' + count + ' retreated';
        }
      } else if (this.kind === 2) {
        v.label = 'Poison · ' + Math.min(this.food, 3) + '/3 kills';
        this.result = this.food + '/3 deaths';
        if (this.food >= 3) {
          if (!v.released) run.emit('venom', v);
          v.released = true;
          v.label = 'Poisons enemies';
          for (const e of nearby)
            if (!this.affected.has(e)) {
              this.affected.add(e);
              fx.apply(e, 'poisoned', { duration: 3, damage: garden.power * 0.15, record: this.record });
            }
          this.result = this.affected.size + ' poisoned';
        }
      } else {
        for (const e of nearby) {
          this.affected.add(e);
          fx.apply(e, 'soulbound', { duration: 0.4, fraction: 0.3, record: this.record });
        }
        this.result = this.affected.size + ' linked';
      }
      if (done) this.visitor = null;
    }
    summary() {
      return {
        title: this.location ? list[this.kind].title : 'Forest',
        info: this.result + (this.record.damage ? ' · ' + Math.round(this.record.damage) + ' damage' : ''),
      };
    }
  }
  return { Visits, list };
})(typeof module !== 'undefined' ? require('./campaign.js') : Campaign);
if (typeof module !== 'undefined') module.exports = Spirits;
