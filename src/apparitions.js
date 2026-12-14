// The board changes more slowly than the creatures. Repaint the ground in
// simulation time, before paving, build previews, towers and combat.
function createHabitat(tiles, ctx, X, Y) {
  const { sin, cos } = Math;
  const clamp = (v) => Math.min(1, Math.max(0, v));
  const cols = 64, rows = 36;
  let last, frame, patches = [];

  function changed(g) {
    const visits = g.garden?.spirits;
    return visits && (last !== visits || frame !== Math.floor(visits.time * 8));
  }

  function ground(g) {
    last = g.garden?.spirits;
    patches = [];
    if (!last) return;
    frame = Math.floor(last.time * 8);
    // A previous wave leaves only scenery. Draw it first so new growth
    // replaces it. Dawn lifts the shadows but keeps the moonlit flowers.
    const add = (land, time, strength, rival) => {
      const alpha = new Uint8ClampedArray(cols * rows);
      const coverage = (x, y) => {
        const at = land.when(x, y);
        const edge = rival ? Math.min(time, rival.when(x, y)) : time;
        return clamp(0.5 + (edge - at) * 0.75) * strength;
      };
      for (let j = 0; j < rows; j++) {
        const y = ((j + 0.5) * 941 / rows - Y(0)) / (Y(1) - Y(0));
        for (let i = 0; i < cols; i++) {
          const x = ((i + 0.5) * 1672 / cols - X(0)) / (X(1) - X(0));
          alpha[j * cols + i] = 255 * coverage(x, y);
        }
      }
      tiles.spread(land.kind, alpha.buffer, cols, rows);
      patches.push({ kind: land.kind, coverage });
    };
    for (const land of last.traces)
      add(land, last.ended, 0.55 * (1 - last.time / 6), last.traces.find((other) => other !== land));
    for (const s of last.visitors) {
      const dawn = s.dawn ? Math.min(1, (s.next - last.time) * 2, (4 - s.next + last.time) * 2) : 0;
      const strength = clamp((last.time - s.arrived) * 2) * (1 - 0.46 * dawn);
      add(s.land, last.time, strength, last.visitors.find((other) => other !== s)?.land);
    }
  }

  function cover(x, y) {
    let area = 0;
    for (const patch of patches) area = Math.max(area, patch.coverage(x, y));
    return area;
  }

  // Each rock, pond and verge changes in place, keeping its footprint.
  function detail(row, x, y, a, b, size, flip) {
    for (const { kind, coverage } of patches) {
      const opacity = coverage(x, y);
      if (opacity < 0.02) continue;
      tiles.save();
      tiles.opacity(opacity);
      tiles.sprite(128 + 4 * row + kind, a, b, size, flip);
      tiles.restore();
    }
  }

  function inhabitants(g) {
    const visits = g.garden?.spirits;
    if (!visits) return;
    for (const spirit of visits.visitors) {
      const t = visits.time - spirit.arrived;
      const { kind, home } = spirit;
      const rise = 1 - (1 - clamp(t / 1.3)) ** 3;
      const bite = spirit.bite ? clamp(1 - (visits.time - spirit.bite) * 3) : 0;
      const x = X(home.x), y = Y(home.y);
      const size = [64, 69, 63, 60][kind] * (0.32 + 0.68 * rise);
      ctx.save();
      ctx.opacity(rise);
      ctx.sprite(127, x, y + 13, size + 8);
      pose(kind, x, y + 10 - size * 0.38, size, t, bite, home.x < 9 ? 1 : -1);
      ctx.sprite(136 + kind, x - size * 0.27, y + 13, size * 0.43);
      ctx.restore();
    }
  }

  function pose(kind, x, y, size, t, bite, facing) {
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
    } else if (kind === 1) {
      const beat = 0.13 - 0.21 * cos(t * 7);
      joint(1, 0.46, 0.49, -beat);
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
    }
  }
  return { changed, ground, cover, detail, inhabitants };
}
