// Species and their combat rules are shared by the forecast and both clients.
// Health is relative to a mite on this wave. Each boss names its base species.
const Enemies = (() => {
  function unit(name, sprite, hp, speed, harm, phase, family) {
    return { name, sprite, hp, speed, harm, phase, family, boss: !!family };
  }
  const species = {
    a: unit('Cinder mite', 12, 1, 1.32, 5),
    r: unit('Pale runner', 13, 0.72, 2.36, 6, 'Sprints after 4 straight tiles, then rests'),
    s: unit('Briar stag', 14, 3.75, 1.06, 14, 'Shields mites within 2 tiles · 25%'),
    b: unit('Ironhorn', 15, 9, 0.83, 25, '50% HP · sheds armor, +30% speed'),
    f: unit('Glowfly', 20, 0.12, 1.8, 1, 'All 24 emerge together, then spread out'),
    n: unit('Mossback', 21, 3.3, 1.05, 10, 'After 3s unharmed · heals 1%/s'),
    w: unit('Trail spider', 22, 3.2, 1.35, 8, 'Silk speeds mites by 45% for 3s'),
    t: unit('Lantern toad', 23, 2, 1.4, 8, 'Leaps at the first bend'),
    v: unit('Mirror fox', 24, 2.2, 1.65, 7, 'First bend · one 2s decoy'),
    c: unit('Quartz crab', 25, 1.95, 1.16, 9, 'First 3 hits deal 80% less damage'),
    A: unit('Ember chain', 26, 2, 1.32, 6, 'Six separately vulnerable segments', 'a'),
    R: unit('Moonchaser', 27, 13, 1.65, 35, 'Sprints on every 4-tile straight', 'r'),
    S: unit('Old Hart', 28, 15.5, 0.9, 40, 'Shields runners within 3 tiles · 50%', 's'),
    k: unit('Crown eater', 29, 29, 0.67, 55, '70% · 4 mites / 30% · 3.5× rush', 'b'),
    F: unit('Hive Queen', 30, 23, 0.88, 40, 'Midway above 50% HP · 24 glowflies', 'f'),
    N: unit('Grove elder', 31, 18, 0.9, 45, 'At 50% · roots for 3s, heals 4%/s even if hit', 'n'),
    W: unit('Silk Matriarch', 32, 14, 1.24, 35, 'Silk speeds mites by 45% until she falls', 'w'),
    T: unit('Marsh king', 33, 15.5, 1.18, 38, 'Leaps at every bend', 't'),
    V: unit('Mist vixen', 34, 18, 1.5, 35, 'Every bend · two 2s decoys', 'v'),
    C: unit('Geode king', 35, 15.5, 1.08, 40, 'Restores 3 crystals at every bend · −80% per hit', 'c'),
  };
  const bosses = ['A', 'R', 'F', 'S', 'T', 'W', 'V', 'N', 'C', 'k'];
  const swarmSize = 24;
  // Fan out gently after a simultaneous start, identically on every retry.
  const glowflySpeed = (index) => 1.65 + ((index * 7) % swarmSize) * 0.015;

  function shield(g, e) {
    if (e.key !== 'a' && e.key !== 'r') return 0;
    const mite = e.key === 'a';
    for (const other of g.enemies) {
      if (other.life <= 0 || other.key !== (mite ? 's' : 'S')) continue;
      if (Math.hypot(e.x - other.x, e.y - other.y) <= (mite ? 2 : 3)) return mite ? 0.25 : 0.5;
    }
    return 0;
  }

  function damaged(g, e) {
    if (e.key === 'n' || e.key === 'N') {
      e.lastHit = e.age;
      e.healing = e.roots > 0;
    }
    if (e.key === 'k' && !e.charging && e.life <= e.hp * 0.3) {
      e.charging = true;
      e.rush = 0;
    }
    if (e.transformed || e.life > e.hp * (e.key === 'k' ? 0.7 : 0.5)) return;
    if (e.key === 'N') {
      e.roots = 3;
      e.healing = true;
    } else if (e.key === 'b') {
      e.resist = {};
      e.speed *= 1.3;
    } else if (e.key === 'k') {
      e.resist = {};
      for (let i = 0; i < 4; i++) g.summon(e, 'a', 1.1 + 0.15 * i);
    } else return;
    e.transformed = true;
    g.emit('grow', e);
  }

  // Snap fractional simulation steps at the boundary of a timed phase.
  const remaining = (time, dt) => (time - dt < 1e-9 ? 0 : time - dt);

  // Healing runs after poison. The elder's single rooted pause is the only
  // exception to the damage-free interval. Damage still resets its timer.
  function recover(e, dt) {
    const rooted = e.roots > 0;
    if (rooted) e.roots = remaining(e.roots, dt);
    e.healing = e.life < e.hp && (rooted || e.age - e.lastHit > 3 + 1e-9);
    if (e.healing) e.life = Math.min(e.hp, e.life + e.hp * dt * (rooted ? 0.04 : 0.01));
    return rooted ? 0 : 1;
  }

  function pace(g, e, dt) {
    switch (e.key) {
      case 'n':
      case 'N':
        return recover(e, dt);
      case 'r':
      case 'R':
        if (e.rest > 0) {
          e.rest = remaining(e.rest, dt);
          return 0;
        }
        if (e.dash > 0) {
          e.dash = remaining(e.dash, dt);
          if (e.dash <= 0) e.rest = 0.6;
          return 1.4;
        }
        break;
      case 't':
      case 'T':
        if (e.leap > 0) {
          e.leap = remaining(e.leap, dt);
          return 4;
        }
        break;
      case 'k':
        if (e.charging) {
          e.rush = Math.min(1, e.rush + dt / 1.5);
          return 1 + 2.5 * e.rush;
        }
        break;
      case 'w':
      case 'W':
        g.silk.set(e.path[Math.floor(e.walked)], e.key === 'W' ? Infinity : g.elapsed + 3);
        break;
      case 'a':
        e.riding = g.silk.get(e.path[Math.floor(e.walked)]) > g.elapsed;
        if (e.riding) return 1.45;
        break;
    }
    return 1;
  }

  function arrive(g, e, i, bend) {
    if (e.key === 'r' || e.key === 'R') {
      if (bend) {
        e.straight = 0;
        if (e.dash > 0) {
          e.dash = 0;
          e.rest = 0.6;
        }
      } else {
        e.straight = (e.straight || 0) + 1;
        if (e.straight === 4 && (!e.ran || e.key === 'R')) {
          e.ran = true;
          e.dash = 1.5;
        }
      }
    }
    if (!bend) return;
    if (e.key === 'C') e.plates = 3;
    if (e.key === 'T' || (e.key === 't' && !e.jumped)) {
      e.jumped = true;
      e.leap = 0.36;
    }
    if (e.key === 'V' || (e.key === 'v' && !e.tricked)) {
      e.tricked = true;
      for (let n = 1; n <= (e.key === 'V' ? 2 : 1); n++) {
        if (i + n < e.path.length - 1) g.summon(e, 'v', 0, i + n);
      }
    }
  }

  function hatch(g, e) {
    e.hatched = true;
    if (e.life <= e.hp / 2) return;
    for (let i = 0; i < swarmSize; i++) g.summon(e, 'f', glowflySpeed(i), undefined, i);
    g.emit('grow', e);
  }

  return { species, bosses, swarmSize, glowflySpeed, shield, damaged, pace, arrive, hatch };
})();
if (typeof module !== 'undefined') module.exports = Enemies;
