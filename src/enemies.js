// Species and their combat rules are shared by the forecast and both clients.
// Health is relative to a mite on this wave. Each boss names its base species.
const Enemies = (() => {
  function unit(name, sprite, hp, speed, harm, phase, family) {
    return { name, sprite, hp, speed, harm, phase, family, boss: !!family };
  }
  // Portraits use the first pose of rows 0–19 in the animation sheet.
  const species = {
    a: unit('Cinder mite', 16, 1, 1.32, 5),
    r: unit('Pale runner', 17, 0.72, 2.36, 6, 'Sprints after 4 straight tiles, then rests'),
    s: unit('Briar stag', 18, 3.75, 1.06, 14, 'Mites within 2 tiles take 25% less damage'),
    b: unit('Ironhorn', 19, 9, 0.83, 25, 'At half health, loses armor and moves 30% faster'),
    f: unit('Glowfly', 20, 0.12, 1.8, 1, 'All 24 emerge together, then spread out'),
    n: unit('Mossback', 21, 3.3, 1.05, 10, 'Heals 1% per second after 3s without taking damage'),
    w: unit('Trail spider', 22, 3.2, 1.35, 8, 'Silk lasts 3s and makes mites 45% faster'),
    t: unit('Lantern toad', 23, 2, 1.4, 8, 'Leaps at the first bend'),
    v: unit('Mirror fox', 24, 2.2, 1.65, 7, 'Creates a decoy for 2s at the first bend'),
    c: unit('Quartz crab', 25, 1.95, 1.16, 9, 'First 3 hits deal 80% less damage'),
    A: unit('Ember chain', 26, 2, 1.32, 6, 'Each of the 6 segments has its own health', 'a'),
    R: unit('Moonchaser', 27, 13, 1.65, 35, 'Sprints after 4 straight tiles. Can sprint again after a bend', 'r'),
    S: unit('Old Hart', 28, 15.5, 0.9, 40, 'Runners within 3 tiles take 50% less damage', 's'),
    k: unit('Crown eater', 29, 29, 0.67, 55, 'At 70% health, spawns 4 mites. At 30%, up to 3.5× speed', 'b'),
    F: unit('Hive Queen', 30, 23, 0.88, 40, 'At halfway, hatches 24 glowflies if over 50% health', 'f'),
    N: unit('Grove elder', 31, 18, 0.9, 45, 'At half health, stops for 3s and heals 4%/s even if hit', 'n'),
    W: unit('Silk Matriarch', 32, 14, 1.24, 35, 'Silk makes mites 45% faster while she’s on the map', 'w'),
    T: unit('Marsh king', 33, 15.5, 1.18, 38, 'Leaps at every bend', 't'),
    V: unit('Mist vixen', 34, 18, 1.5, 35, 'Creates 2 decoys for 2s at every bend', 'v'),
    C: unit('Geode king', 35, 15.5, 1.08, 40, 'Each bend restores 3 crystals. Each blocks 80% of a hit', 'c'),
  };
  // Sprite width in board pixels and stride length in tiles, in sheet order.
  // The animation baker and both clients share these to keep feet planted.
  const unitSize = [54, 68, 75, 78, 28, 67, 65, 60, 67, 67, 54, 96, 101, 105, 92, 96, 96, 95, 96, 96];
  const stride = [
    0.4, 1.26, 0.66, 0.56, 0, 0.98, 0.44, 0.75, 1.2, 0.45, 0.41, 1.66, 0.84, 0.76, 0, 1.15, 0.64, 0.95, 1.55,
    0.65,
  ];
  const bosses = ['A', 'R', 'F', 'S', 'T', 'W', 'V', 'N', 'C', 'k'];
  const swarmSize = 24;
  // Pair each variant's name with the value used by both its ability and its forecast.
  function variants(second, third, ability) {
    return [second, third].map(([name, value]) => Object.assign({ name }, ability(value)));
  }
  const upgrades = {
    A: variants(['Cinder spine', 7], ['Inferno chain', 8], (segments) => ({
      segments,
      phase: 'Each of the ' + segments + ' segments has its own health',
    })),
    R: variants(['Frostfang', 55], ['Eclipse wolf', 70], (bonus) => ({
      sprint: 1 + bonus / 100,
      phase: 'Sprints ' + bonus + '% faster after 4 straight tiles per stretch',
    })),
    F: variants(['Amber Queen', 30], ['Sun Empress', 36], (flies) => ({
      flies,
      phase: 'At halfway, hatches ' + flies + ' glowflies if over 50% health',
    })),
    S: variants(['Autumn Hart', 60], ['Sunfire Hart', 70], (percent) => ({
      shield: percent / 100,
      phase: 'Runners within 3 tiles take ' + percent + '% less damage',
    })),
    T: variants(['Lotus king', 4.5], ['Marsh titan', 5], (leapSpeed) => ({
      leapSpeed,
      phase: 'Leaps at ' + leapSpeed + '× speed at every bend',
    })),
    W: variants(['Thornweaver', 60], ['Veilweaver', 75], (bonus) => ({
      silkSpeed: 1 + bonus / 100,
      phase: 'Silk makes mites ' + bonus + '% faster while she’s on the map',
    })),
    V: variants(['Tide vixen', 3], ['Aurora vixen', 4], (decoys) => ({
      decoys,
      phase: 'Creates ' + decoys + ' decoys for 2s at every bend',
    })),
    N: variants(['Bloom elder', 6], ['Everroot', 8], (percent) => ({
      rootHeal: percent / 100,
      phase: 'At half health, stops for 3s and heals ' + percent + '%/s even if hit',
    })),
    C: variants(['Shard king', 4], ['Geode titan', 5], (crystals) => ({
      crystals,
      phase: 'Each bend restores ' + crystals + ' crystals. Each blocks 80% of a hit',
    })),
    k: variants(['Crown breaker', 6], ['Kingsbane', 8], (mites) => ({
      mites,
      phase: 'At 70% health, spawns ' + mites + ' mites. At 30%, up to 3.5× speed',
    })),
  };

  function customBoss(seed, encounter) {
    const index = ((seed % bosses.length) + encounter) % bosses.length;
    return bossVariant(bosses[index], Math.min(3, 1 + Math.floor(encounter / bosses.length)));
  }

  function bossVariant(key, bossLevel) {
    const boss = Object.assign({}, species[key], { key, bossLevel });
    if (bossLevel === 1) return boss;
    // The two halves of boss-levels.webp follow the same order as the rotation.
    boss.sprite = 36 + (bossLevel - 2) * bosses.length + bosses.indexOf(key);
    return Object.assign(boss, upgrades[key][bossLevel - 2]);
  }

  // Fan out gently after a simultaneous start, identically on every retry.
  const glowflySpeed = (index, count = swarmSize) => 1.65 + ((index * 7) % count) * (0.36 / count);

  function shield(g, e) {
    if (e.key !== 'a' && e.key !== 'r') return 0;
    const mite = e.key === 'a';
    for (const other of g.enemies) {
      if (other.life <= 0 || other.key !== (mite ? 's' : 'S')) continue;
      if (Math.hypot(e.x - other.x, e.y - other.y) <= (mite ? 2 : 3))
        return mite ? 0.25 : (other.shield ?? 0.5);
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
      const count = e.mites ?? 4;
      const spacing = 0.45 / (count - 1);
      for (let i = 0; i < count; i++) g.summon(e, 'a', 1.1 + spacing * i);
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
    if (e.healing) e.life = Math.min(e.hp, e.life + e.hp * dt * (rooted ? (e.rootHeal ?? 0.04) : 0.01));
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
          return e.sprint ?? 1.4;
        }
        break;
      case 't':
      case 'T':
        if (e.leap > 0) {
          e.leap = remaining(e.leap, dt);
          return e.leapSpeed ?? 4;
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
        g.silk.set(e.path[Math.floor(e.walked)], {
          until: e.key === 'W' ? Infinity : g.elapsed + 3,
          speed: e.silkSpeed ?? 1.45,
        });
        break;
      case 'a': {
        const trail = g.silk.get(e.path[Math.floor(e.walked)]);
        e.riding = trail?.until > g.elapsed;
        if (e.riding) return trail.speed;
        break;
      }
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
    if (e.key === 'C') e.plates = e.crystals ?? 3;
    if (e.key === 'T' || (e.key === 't' && !e.jumped)) {
      e.jumped = true;
      e.leap = 0.36;
    }
    if (e.key === 'V' || (e.key === 'v' && !e.tricked)) {
      e.tricked = true;
      for (let n = 1; n <= (e.key === 'V' ? (e.decoys ?? 2) : 1); n++) {
        if (i + n < e.path.length - 1) g.summon(e, 'v', 0, i + n);
      }
    }
  }

  function hatch(g, e) {
    e.hatched = true;
    if (e.life <= e.hp / 2) return;
    const count = e.flies ?? swarmSize;
    for (let i = 0; i < count; i++) g.summon(e, 'f', glowflySpeed(i, count), undefined, i);
    g.emit('grow', e);
  }

  return { species, unitSize, stride, bosses, bossVariant, customBoss, swarmSize, glowflySpeed, shield, damaged, pace, arrive, hatch };
})();
if (typeof module !== 'undefined') module.exports = Enemies;
