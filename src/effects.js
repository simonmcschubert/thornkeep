// Gameplay effects, independent of the animations in forest.js. One State per wave.
// apply(enemy, id, options) takes a duration in game seconds (except for fear)
// and an optional statistics record. Distances are in tiles, bonuses are fractions.
// Damage is per second for poison and fire, per tile for bleeding, flat otherwise.
// A burning trail lasts 'trail' seconds independently of the enemy that left it.
const Effects = (() => {
  const list = [
    ['chilled', 'Chilled', 'Moves more slowly.', 'slow'],
    ['poisoned', 'Poisoned', 'Takes damage over time.', 'damage'],
    ['cursed', 'Cursed', 'Loses its resistances and moves more slowly.'],
    ['burning', 'Burning', 'Leaves a damaging trail behind.', 'damage', 'trail'],
    ['marked', 'Marked', 'Takes more damage.', 'bonus'],
    ['frightened', 'Frightened', 'Runs back along the path once per enemy.'],
    ['charged', 'Charged', 'When two charged enemies get close, both take damage.', 'damage', 'radius'],
    [
      'soulbound',
      'Soulbound',
      'The nearest linked enemy also takes part of the damage.',
      'fraction',
    ],
    ['bleeding', 'Bleeding', 'Takes damage for each tile traveled, in either direction.', 'damage'],
    ['volatile', 'Volatile', 'Explodes on death, damaging nearby enemies.', 'damage', 'radius'],
    ['haunted', 'Haunted', 'When this enemy dies, its other effects pass to the nearest enemy.'],
  ].map(([id, name, info, ...fields]) => ({ id, name, info, fields }));
  const definitions = new Map(list.map((effect) => [effect.id, effect]));
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const tile = (e) => Math.round(e.x) + ',' + Math.round(e.y);

  // Towers set these timers directly. Other sources can extend the strongest dose.
  function chill(e, slow, duration, record) {
    e.slow = slow;
    e.slowTime = duration;
    e.slowRecord = record;
  }
  function poison(e, damage, duration, record, spread) {
    e.venom = damage;
    e.poisonTime = duration;
    e.poisonRecord = record;
    e.spread = spread;
  }

  class State {
    constructor(run) {
      this.run = run;
      this.active = new Map();
      this.fled = new WeakSet();
      this.trails = new Map();
    }

    // Clear just the departing spirit’s spell. A tower can replace a dose,
    // and a retreat caused by a mutation must still finish across a border.
    enter(e, spirit) {
      if (e.spirit === spirit) return;
      if (e.spirit) {
        const { record } = e.spirit;
        if (e.poisonRecord === record) e.poisonTime = e.venom = 0;
        const effects = this.active.get(e);
        if (effects) {
          for (const [id, effect] of effects) if (effect.record === record) effects.delete(id);
        }
      }
      e.spirit = spirit;
    }

    // Read the same chill and poison that Run.move already ticks for Frost and Venom.
    get(e, id) {
      if (id === 'chilled' && e.slowTime > 0)
        return { duration: e.slowTime, slow: e.slow, record: e.slowRecord };
      if (id === 'poisoned' && e.poisonTime > 0)
        return { duration: e.poisonTime, damage: e.venom, record: e.poisonRecord };
      return this.active.get(e)?.get(id);
    }

    apply(e, id, options = {}) {
      const definition = definitions.get(id);
      if (!definition) throw new Error('Unknown effect: ' + id);
      if (e.life <= 0 || e.decoy) return false;
      for (const key of definition.fields)
        if (!Number.isFinite(options[key]) || options[key] <= 0)
          throw new RangeError(id + ' needs a positive ' + key);
      if (options.slow > 1 || options.fraction > 1) throw new RangeError('Expected a fraction of one');
      const effect = Object.assign({}, options);
      if (id === 'frightened') {
        if (this.fled.has(e) || !(e.walked > 0)) return false;
        effect.tiles = Math.min(e.walked, options.tiles ?? 2);
        if (!(effect.tiles > 0)) return false;
        this.fled.add(e);
      } else if (!Number.isFinite(effect.duration) || effect.duration <= 0) return false;

      const current = this.get(e, id);
      if (current) effect.duration = Math.max(current.duration, effect.duration);
      if (id === 'chilled') {
        if (!current || effect.slow >= current.slow) chill(e, effect.slow, effect.duration, effect.record);
        else e.slowTime = effect.duration;
      } else if (id === 'poisoned') {
        if (!current || effect.damage >= current.damage)
          poison(e, effect.damage, effect.duration, effect.record);
        else e.poisonTime = effect.duration;
      } else {
        if (!this.active.has(e)) this.active.set(e, new Map());
        this.active.get(e).set(id, effect);
      }
      return true;
    }

    // Use in the hit calculation before subtracting health. Never edit shared resistances.
    multiplier(e, type) {
      const resist = this.get(e, 'cursed') ? 0 : e.resist[type] || 0;
      return (1 - resist) * (1 + (this.get(e, 'marked')?.bonus || 0));
    }

    nearest(e, id, radius = Infinity) {
      let target;
      for (const other of this.run.enemies) {
        if (other === e || other.decoy || other.life <= 0 || (id && !this.get(other, id))) continue;
        const d = distance(e, other);
        if (d <= radius && (!target || d < radius)) {
          target = other;
          radius = d;
        }
      }
      return target;
    }

    // Supply actual health removed, after resistance and capped at remaining health.
    damaged(e, removed) {
      const bond = this.get(e, 'soulbound');
      if (!bond || !removed || this.sharing) return;
      const other = this.nearest(e, 'soulbound');
      if (!other) return;
      this.sharing = true;
      try {
        this.run.strike(other, removed * bond.fraction, 0, bond.record);
      } finally {
        this.sharing = false;
      }
    }

    // Before moving, turn the normal step into a signed distance along the current path.
    travel(e, step) {
      const fear = this.get(e, 'frightened');
      if (!fear) return step;
      // A new plant may have closed a square behind the enemy.
      const blocked = e.path && this.run.plants.has(e.path[Math.floor(e.walked) - 1]);
      const limit = blocked ? e.walked % 1 : e.walked;
      const back = Math.min(fear.tiles, limit, step);
      fear.tiles -= back;
      if (fear.record) fear.record.tiles = (fear.record.tiles || 0) + back;
      if (fear.tiles <= 0 || back >= limit) this.active.get(e).delete('frightened');
      return -back;
    }

    // Called after each movement step. Use actual distance, never a change in path
    // length (planting during a wave can reset walked without moving the enemy).
    moved(e, tiles) {
      if (!tiles || e.life <= 0) return;
      const fire = this.get(e, 'burning');
      if (fire) {
        const key = tile(e);
        const old = this.trails.get(key);
        if (!old || fire.damage >= old.damage)
          this.trails.set(key, { duration: fire.trail, damage: fire.damage, record: fire.record });
      }
      const bleed = this.get(e, 'bleeding');
      if (bleed) {
        const damage = bleed.damage * (bleed.ofMaxHealth ? e.hp : 1);
        this.run.strike(e, Math.abs(tiles) * damage, 0, bleed.record);
      }
    }

    // Once per simulation step, after movement.
    tick(dt) {
      if (dt <= 0) return;
      for (const e of this.run.enemies) {
        if (e.life <= 0 || e.decoy) continue;
        const fire = this.trails.size && this.trails.get(tile(e));
        if (fire)
          this.run.strike(e, Math.min(dt, fire.duration) * fire.damage, 0, fire.record);
        const charge = this.get(e, 'charged');
        if (!charge || e.life <= 0) continue;
        const other = this.nearest(e, 'charged', charge.radius);
        if (!other) continue;
        const partner = this.get(other, 'charged');
        this.active.get(e).delete('charged');
        this.active.get(other).delete('charged');
        this.run.emit?.('thunder', e, other);
        this.run.strike(e, charge.damage, 0, charge.record);
        this.run.strike(other, partner.damage, 0, partner.record);
      }
      for (const [key, fire] of this.trails) {
        fire.duration -= dt;
        if (fire.duration <= 0) this.trails.delete(key);
      }
      for (const [e, effects] of this.active) {
        const elapsed = dt / (1 + (this.run.flowerAt?.(e)?.linger || 0));
        for (const [id, effect] of effects) {
          if (id === 'frightened') continue;
          effect.duration -= elapsed;
          if (effect.duration <= 0) effects.delete(id);
        }
        if (!effects.size || e.life <= 0) this.active.delete(e);
      }
    }

    copy(e, other, skipHaunted = false) {
      let copied = false;
      for (const { id } of list) {
        if (skipHaunted && id === 'haunted') continue;
        const remaining = this.get(e, id);
        if (remaining && e.spirit && remaining.record === e.spirit.record && other.spirit !== e.spirit) continue;
        if (remaining && this.apply(other, id, remaining)) copied = true;
      }
      return copied;
    }

    steal(e, bag) {
      for (const { id } of list) {
        // Never interrupt a retreat, disarm a blast or unravel the Weaver's web.
        if (id === 'frightened' || id === 'volatile' || id === 'soulbound') continue;
        const effect = this.get(e, id);
        if (!effect) continue;
        bag.set(id, effect);
        if (id === 'chilled') e.slow = e.slowTime = 0;
        else if (id === 'poisoned') e.poisonTime = e.venom = 0;
        else this.active.get(e).delete(id);
      }
    }

    // Called on a kill, never on a leak. The heir can inherit Volatile, but
    // Haunted itself ends here. Consume death triggers before any chain reaction.
    death(e) {
      const ghost = this.get(e, 'haunted');
      const blast = this.get(e, 'volatile');
      const heir = ghost && this.nearest(e);
      if (heir) this.copy(e, heir, true);
      this.active.delete(e);
      if (blast) this.run.emit?.('blast', e, null, blast.radius);
      if (blast)
        for (const other of this.run.enemies)
          if (other !== e && !other.decoy && other.life > 0 && distance(e, other) <= blast.radius &&
              (!e.spirit || blast.record !== e.spirit.record || other.spirit === e.spirit))
            this.run.strike(other, blast.damage, 0, blast.record);
    }
  }

  return { list, State, chill, poison };
})();
if (typeof module !== 'undefined') module.exports = Effects;
