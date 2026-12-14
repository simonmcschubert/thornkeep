// One actor at a time. The simulation owns the visit and its exact footprint.
// Only the painting and its trailing particles survive the end of the spell.
function createApparition(ctx, X, Y, center, { glint, firefly, spore, spark, mist }) {
  const { sin, cos, PI } = Math;
  const clamp = (t) => Math.max(0, Math.min(1, t));
  const ease = (t) => 1 - (1 - clamp(t)) ** 3;
  const styles = [
    { light: '#35ffcd', rim: '#93ffe3', star: spark + 2, size: 176 },
    { light: '#ce6dff', rim: '#f2caff', star: spark + 9, size: 202 },
    { light: '#acff38', rim: '#e5ff86', star: spark + 11, size: 152 },
    { light: '#55caff', rim: '#c4f6ff', star: spark + 6, size: 184 },
  ];
  let scene;

  // Choose a clear flank once. A tower built during the visit mustn't make
  // the spirit jump across the path. Leave room for the name and the dock.
  function stage(g, spirit) {
    const u = X(spirit.x), v = Y(spirit.y);
    const lanes = [].concat(...g.paths).map(center);
    let best = Infinity, x, y;
    for (const [dx, dy] of [[208, -91], [165, -161], [208, 87], [165, 154]]) {
      for (const side of [-1, 1]) {
        const a = u + side * dx, b = v + dy;
        if (a < 140 || a > 1532 || b < 242 || b > 674) continue;
        const covers = (px, py) => Math.abs(px - a) < 145 &&
          Math.abs(py - b - Math.sign(dy) * 23) < 157;
        let score = lanes.filter(([px, py]) => covers(px, py)).length;
        for (const t of g.plants.values()) if (covers(X(t.x), Y(t.y))) score += 3;
        if (score < best) {
          best = score;
          x = a;
          y = b;
        }
      }
    }
    return { spirit, visits: g.garden.spirits, wave: g.waveIndex, u, v, x, y, facing: x < u ? 1 : -1,
      fade: 0, food: 0, bite: -1 };
  }

  function pose(kind, x, y, size, t, enter, leave, bite) {
    const { facing } = scene;
    // All three layers share a canvas. Rotate each around its painted joint.
    function joint(row, px, py, angle) {
      const dx = (px - 0.5) * size, dy = (py - 0.5) * size;
      ctx.apparition(kind + 4 * row, x + facing * (dx * (1 - cos(angle)) + dy * sin(angle)),
        y + dy * (1 - cos(angle)) - dx * sin(angle), size, angle, 1, facing < 0);
    }
    const body = () => ctx.apparition(kind, x, y, size, 0, 1, facing < 0);
    if (kind === 0) {
      joint(1, 0.44, 0.32, 0.055 * sin(t * 4));
      body();
      joint(2, 0.27, 0.63, 0.095 * sin(t * 3.6 - 1));
      ctx.sprite(spark + 2, x + facing * size * 0.26, y, 42 + 14 * sin(t * 6));
    } else if (kind === 1) {
      const beat = 0.13 - 0.21 * cos(t * 7) + 0.42 * (1 - enter + leave);
      joint(1, 0.46, 0.44, -beat);
      joint(2, 0.7, 0.44, beat);
      body();
    } else if (kind === 2) {
      body();
      joint(1, 0.45, 0.49, 0.034 * sin(t * 4) + 0.09 * bite);
      joint(2, 0.46, 0.64, -0.07 * sin(t * 4) - 0.38 * bite);
    } else {
      body();
      joint(1, 0.38, 0.38, 0.063 * sin(t * 5));
      joint(2, 0.62, 0.38, 0.063 * cos(t * 5));
      ctx.stamp(glint, x + facing * size * 0.065, y - size * 0.34, 33, 33, false);
    }
  }

  function spell(g, kind, t, x, y, style) {
    const { visits, spirit } = scene;
    if (kind === 1) {
      for (const tower of g.plants.values()) {
        if (g.haste(tower) >= 0) continue;
        const a = X(tower.x), b = Y(tower.y) - 41 + 4 * sin(t * 4 + tower.id);
        ctx.glow(a, b, 33, '#b047ffae');
        ctx.sprite(style.star, a, b, 34);
      }
      return;
    }
    if (kind === 2) return;
    // Keep the silk and soul trails legible even during a swarm.
    let count = 0, last;
    for (const e of g.enemies) {
      if (e.decoy || e.life <= 0) continue;
      const returning = kind === 0 && spirit.released;
      if (returning ? !g.garden.fx.get(e, 'volatile') : !visits.inside(e)) continue;
      const a = X(e.x), b = Y(e.y) - 8;
      const start = kind === 0 ? x + scene.facing * 45 : x;
      const bend = kind === 0 ? -47 : 27;
      const strand = (p) => [start + (a - start) * p, y + (b - y) * p + bend * 4 * p * (1 - p)];
      const points = Array.from({ length: 9 }, (_, i) => strand(i / 8));
      const color = returning ? '#ffb338' : style.light;
      ctx.line(points, color + '53', returning ? 9 : 4);
      ctx.line(points, returning ? '#fff1aa' : style.rim + 'bc', returning ? 2 : 1);
      const p = (t * 1.65 + count * 0.37) % 1;
      ctx.stamp(returning ? firefly : spore, ...strand(returning || kind === 3 ? p : 1 - p), 30, 30, false);
      if (kind === 3) {
        const knot = points[5];
        if (last) ctx.line([last, [(last[0] + knot[0]) / 2, (last[1] + knot[1]) / 2 + 11], knot],
          '#caf7ffb0', 1);
        ctx.stamp(glint, ...knot, 15, 15, false);
        last = knot;
      }
      if (++count === 5) break;
    }
  }

  function paint(g, current) {
    const { x, y, u, v, spirit, visits, fade, age: t, food } = scene;
    const kind = visits.kind, style = styles[kind];
    const rx = spirit.radius * 70, ry = spirit.radius * 57;
    const enter = ease(t / 0.72), leave = fade * fade;
    const alpha = clamp(t * 6) * (1 - leave);
    const active = t - (spirit.starts - spirit.arrived);
    const bite = sin(PI * clamp((t - scene.bite) / 0.36));
    const turn = [0.6, -0.34, 0.28, -0.16][kind] * t;
    const pulse = sin(t * 4);
    const warning = spirit.warning;
    const ink = warning ? '#ffdb8d' : style.rim;
    const wake = kind === 1 && !current && g.elapsed >= spirit.ends;
    const bloom = kind === 2 && spirit.released;
    const surge = wake ? fade : bloom ? (t - scene.bite) / 0.64 : active / 0.58;

    // Project the wreath onto the ground. The fine ring is always the exact
    // radius, even while the wave of light is spreading out to meet it.
    if (current) {
      ctx.oval(u, v, rx, ry, style.light + (warning ? '0c' : '19'));
      ctx.ring(u, v, rx, ry, ink, warning ? 2.4 : 1.6, warning);
    }
    ctx.opacity(alpha * (warning ? 0.4 : 0.83) * (1 - fade));
    ctx.apparition(12 + kind, u, v, rx * 2.52, turn, ry / rx);
    for (let i = 0; i < 8; i++) {
      const angle = i * PI / 4 - turn;
      const px = u + rx * cos(angle), py = v + ry * sin(angle);
      const gleam = 22 + 10 * sin(7 * t + 3 * i);
      ctx.opacity(alpha * (1 - fade));
      ctx.stamp(warning ? firefly : glint, px, py, gleam, gleam, false);
      ctx.oval(px, py, 2, 2, '#fffbd6');
    }
    if (!warning && surge > 0 && surge < 1) {
      ctx.opacity(1 - surge);
      ctx.apparition(12 + kind, u, v, rx * 2.46 * ease(surge), -turn, ry / rx);
      ctx.glow(u, v, rx, style.light + '6a');
    }

    const drift = 1 - enter;
    const a = x + (u - x) * (kind === 0 ? drift * 0.75 + leave : 0) + 5 * sin(3 * t);
    const b = y + [24, -77, 65, -105][kind] * drift + [24, -96, 52, -111][kind] * leave
      + (kind === 1 ? 7 * cos(t * 7) : 5 * sin(t * 3)) - bite * 6;
    const growth = kind === 2 ? 10 * food : 0;
    const cast = sin(PI * clamp(active / 0.48));
    const size = (style.size + growth) * (1 - 0.64 * drift - 0.61 * leave + 0.06 * bite + 0.08 * cast);
    ctx.opacity(alpha);
    if (current && !warning) spell(g, kind, t, a, b, style);
    if (kind === 3 && (drift || fade)) {
      // The weaver lowers itself on a single silver thread and climbs back.
      ctx.line([[x, y - 164], [a, b - 28]], '#c1f3ffac', 1.4);
      ctx.stamp(glint, x, y - 164, 29, 29, false);
    }
    ctx.glow(a, b, 124, '#001120fe');
    ctx.glow(a, b, 112 + pulse * 8, style.light + 'ac');
    ctx.opacity(alpha * (0.42 + 0.56 * (drift + fade)));
    ctx.apparition(12 + kind, a, b, 235 - 44 * drift + fade * 42, -turn * 2, 1);

    // Sparks wind into the portal, then break free in the spirit's wake.
    for (let i = 0; i < 16; i++) {
      const p = (i * 0.618 + t * 0.5) % 1;
      const angle = 2.4 * i + turn * 2;
      const r = 65 + p * 38 + 55 * (drift + fade);
      const px = a + cos(angle) * r, py = b + sin(angle) * r * 0.85 - 26 * p;
      ctx.opacity(sin(p * PI) * (1 - fade));
      if (i % 3) ctx.stamp(i % 2 ? firefly : spore, px, py, 18, 18, false);
      else ctx.sprite(style.star, px, py, 17 + 10 * p);
    }
    ctx.opacity(alpha * (1 - fade));
    pose(kind, a, b, size, t, enter, leave, bite);
    if (drift || fade) {
      ctx.opacity((drift + sin(fade * PI)) * 0.85);
      ctx.stamp(mist, a, b, 157, 157, false);
      ctx.sprite(style.star, a, b, 125);
    }
    ctx.opacity(clamp((t - 0.12) * 5) * clamp(1 - fade * 3));
    const label = y + (y < v ? -132 : 128);
    ctx.trim('wings', x - 125, label - 29, 250, 58);
    ctx.text(x, label - 11, spirit.title, 19, '#ffdc95', 'center', true, 0, true);
    ctx.text(x, label + 10, spirit.label, 16, style.rim, 'center', true);
    ctx.opacity(1);
  }

  return (g, dt, fraction) => {
    const visits = g.garden?.spirits;
    const visitor = g.active && visits?.visitor;
    if (visitor) {
      if (scene?.spirit !== visitor) scene = stage(g, visitor);
      scene.age = g.elapsed - visitor.arrived + clamp(fraction) * Thornkeep.step;
      if (scene.food < Math.min(3, visits.food)) {
        scene.food = Math.min(3, visits.food);
        scene.bite = scene.age;
      }
    } else {
      if (!scene) return;
      scene.fade += dt / 0.78;
      if (scene.visits !== visits || (g.active && scene.wave !== g.waveIndex) || scene.fade >= 1) {
        scene = null;
        return;
      }
      scene.age += dt;
    }
    paint(g, visitor);
  };
}
