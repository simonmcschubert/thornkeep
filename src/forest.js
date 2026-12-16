// All three paintings share the same ground projection. The first three
// pairs index the wide terrain sheet. Single tiles and foliage use relics.
const landscapes = [
  {
    id: 'terrace',
    name: 'Terrace',
    water: [0, 1],
    ruin: [2, 3],
    path: [4, 5],
    rocks: [72, 73, 74, 75],
    ponds: [76, 77],
    burrow: 78,
    nest: 79,
    branch: 80,
    detail: 81,
    grass: 82,
    glow: '#ffc36499',
    cascade: 1563,
  },
  {
    id: 'moonveil',
    name: 'Moonveil',
    water: [6, 6],
    ruin: [8, 9],
    path: [7, 7],
    rocks: [84, 85],
    ponds: [86],
    burrow: 87,
    nest: 88,
    branch: 89,
    detail: 90,
    grass: 91,
    glow: '#fadb7994',
    cascade: 1598,
  },
  {
    id: 'eclipse',
    name: 'Eclipse',
    water: [10, 10],
    ruin: [12, 13],
    path: [11, 11],
    rocks: [92, 93],
    ponds: [94],
    burrow: 95,
    nest: 96,
    branch: 97,
    detail: 98,
    grass: 99,
    glow: '#ff672488',
    cascade: 0,
  },
];

const defaultLandscape = landscapes.find((item) => item.id === 'moonveil');

function createForest(tiles, ctx, pathInk, air = ctx) {
  let landscape = defaultLandscape;
  const { cell, edgeTile, x, y, surrounding, width, height, stats } = Thornkeep;
  const X = (c) => 241 + c * 70,
    Y = (r) => 185 + r * 57;
  const center = (id) => [X(x(id)), Y(y(id))];
  const colors = [
    '#ffe2ac',
    '#fff4c9',
    '#ffb04a',
    '#ff875b',
    '#ff627a',
    '#cafe57',
    '#96eaff',
    '#fc88cd',
    '#c8caff',
    '#d791ff',
    '#54dfff',
    '#b6f558',
    '#ffae50',
  ];
  const { unitSize, stride } = Thornkeep.enemy;
  const plot = 320,
    shadow = 321,
    firefly = 322,
    spore = 323,
    ripple = 324,
    glint = 325,
    mist = 326,
    leaf = 327,
    butterfly = 328,
    silk = 335,
    frost = 336,
    shield = 337,
    chill = 338,
    poison = 339,
    sting = 340,
    flash = 341,
    swallow = 342,
    moth = 352;
  const W = 1672,
    H = 941;
  // The magic sheet begins with one light per flower, in catalogue order.
  const spark = 100,
    briar = 113,
    firstRank = 114;
  const bursts = { blast: 119, bloom: 120, frost: 121, grow: 122, venom: 123 };
  const upperJaw = 124,
    lowerJaw = 125,
    orbit = 126,
    roots = 127;
  // Offsets from the center of each painted blossom.
  const heartX = [0, 0, 0, 0, 0, 0.035, 0, 0.02, 0, -0.13, 0, 0.094, 0.015];
  const heartY = [-0.2, -0.22, -0.17, -0.105, -0.08, -0.105, -0.1, -0.18, -0.105, -0.16, -0.24, -0.2, -0.115];
  const plantSize = (t) => (t.type ? 78 + t.level : 62);
  const plantOffset = (size) => 22 - size * 0.44;
  const blossoms = [];
  function heart(t) {
    const size = plantSize(t);
    return [
      X(t.x) + heartX[t.type] * size,
      Y(t.y) + plantOffset(size) + heartY[t.type] * size,
    ];
  }
  const effects = [];
  const habitat = createHabitat(tiles, ctx, X, Y);
  const motes = Array.from({ length: 22 }, (_, i) => ({
    x: (i * 733 + 109) % W,
    y: (i * 397 + 182) % H,
    phase: i * 2.4,
  }));

  function pick(px, py, map) {
    const c = Math.round((px - X(0)) / 70);
    const r = Math.round((py - Y(0)) / 57);
    if (c >= 0 && c < width && r >= 0 && r < height) return cell(c, r);
    for (const id of [map.gate, ...map.entrances]) {
      const [a, b] = center(id);
      const nest = id === map.gate;
      if (Math.abs(px - a) <= (nest ? 100 : 62) && Math.abs(py - b) <= (nest ? 60 : 52)) return id;
    }
    return -1;
  }
  function edge(p, at, color, weight = 3) {
    const [a, b] = center(at);
    p.outline(a - 33, b - 26, 66, 52, color, weight);
  }
  function range(t) {
    const [a, b] = center(t.id);
    if (t.range === Infinity) {
      tiles.rect(X(-0.5), Y(-0.5), width * 70, height * 57, colors[t.type] + '18');
      tiles.outline(X(-0.5), Y(-0.5), width * 70, height * 57, colors[t.type] + 'cf', 2);
    } else if (t.type === 4) {
      for (const id of surrounding[t.id]) edge(tiles, id, colors[4]);
    } else {
      tiles.oval(a, b, t.range * 70, t.range * 57, colors[t.type] + '14');
      tiles.ring(a, b, t.range * 70, t.range * 57, colors[t.type] + 'cf', 2, true);
    }
  }

  // Ease the trail through corners, staying inside the traversed cells.
  function trail(points) {
    const line = [points[0]];
    for (let i = 1; i < points.length - 1; i++) {
      const [a, b] = points[i - 1],
        [u, v] = points[i],
        [c, d] = points[i + 1];
      if (a === c || b === d) continue;
      line.push(
        [u + (a - u) * 0.42, v + (b - v) * 0.42],
        [u + (a + c - u * 2) * 0.08, v + (b + d - v * 2) * 0.08],
        [u + (c - u) * 0.42, v + (d - v) * 0.42]
      );
    }
    line.push(points[points.length - 1]);
    return line;
  }
  function lane(p, path, opacity, guide) {
    p.save();
    const points = path.map(center);
    const line = trail(points);
    p.opacity(opacity * 0.82);
    // The broken edge of each stretch overlaps its neighbours. Keep the
    // irregularity tied to the map so a path edit never reshuffles the paving.
    for (let i = path.length - 1; i > 0; i--) {
      const [a, b] = points[i];
      const [u, v] = points[i - 1];
      const id = path[i];
      const wave = Math.sin(id * 1.77);
      const side = Math.cos(id * 2.45);
      const midX = (a + u) / 2 + wave * 4;
      const midY = (b + v) / 2 + side * 4;
      p.save();
      p.translate(midX, midY);
      p.rotate((a === u ? Math.PI / 2 : 0) + wave * 0.1 + (id % 3 ? 0 : Math.PI));
      const variant = side > 0 ? 0 : 1;
      const w = (a === u ? 84 : 96) + wave * 7, h = 61 + side * 8;
      p.terrain(landscape.path[variant], 0, 0, w, h);
      // Keep the lane legible against a changing floor, even in Moonveil.
      const strength = habitat.cover(x(id), y(id));
      if (strength) {
        p.opacity(opacity * strength * 0.83);
        p.terrain(landscapes[0].path[variant], 0, 0, w, h);
      }
      p.restore();
      if (id % 3) {
        const offset = side > 0 ? 21 : -21;
        p.sprite(
          id % 5 ? landscape.grass : landscape.detail,
          midX + (a === u ? offset : 0),
          midY + (b === v ? offset : 0),
          23 + 6 * wave,
          side < 0
        );
      }
    }
    if (!guide) {
      p.restore();
      return;
    }
    p.opacity(opacity);
    p.line(line, '#36281997', 6);
    p.line(line, '#ffb338', 3.2, true);
    p.line(line, '#fff5c3', 1.7);
    // Mark both crossings. Count back from the exit so merged arrows line up.
    const first = path.indexOf(edgeTile(path[0]));
    const last = path.indexOf(edgeTile(path[path.length - 1])) + 1;
    for (let i = first; i <= last; i++) {
      const delta = path[i] - path[i - 1];
      if (i !== first && (last - i) % 2 && path[i + 1] - path[i] === delta) continue;
      const [a, b] = points[i - 1],
        [u, v] = points[i];
      p.save();
      p.translate((a + u) / 2, (b + v) / 2);
      p.rotate(Math.atan2(v - b, u - a));
      const arrow = [
        [-5, -7],
        [6, 0],
        [-5, 7],
      ];
      p.line(arrow, '#463010d9', 6);
      p.line(arrow, '#ffefa9', 3);
      p.restore();
    }
    p.restore();
  }
  function tower(t, selected) {
    const [a, b] = center(t.id);
    const size = plantSize(t);
    tiles.sprite(roots, a + 5, b + 17, size + 22);
    if (selected === t.id) edge(tiles, t.id, '#ffebac');
    const [u, v] = heart(t);
    tiles.glow(u, v, size * 0.58, colors[t.type] + (t.level ? '72' : '59'));
    tiles.sprite(Thornkeep.towers[t.type].sprite, a, b + plantOffset(size), size);
    blossoms.push({ type: t.type, u, v });
  }
  function hedge(t, other) {
    if (t.x !== other.x && t.y !== other.y) return;
    const [a, b] = center(t.id),
      [u, v] = center(other.id);
    const cx = (a + u) / 2,
      cy = (b + v) / 2 + 11;
    tiles.save();
    tiles.translate(cx, cy);
    tiles.rotate(Math.atan2(v - b, u - a));
    tiles.sprite(briar, 0, 0, 61, t.id % 2 === 0);
    tiles.restore();
  }
  function opportunity(id, t, info) {
    range({ id, type: t.type, range: t.range });
    for (const p of info.marks) {
      if (p !== edgeTile(p)) continue;
      const [a, b] = center(p);
      tiles.oval(a, b, 7, 6, colors[t.type]);
    }
    for (const p of info.extra) {
      if (p === edgeTile(p)) tiles.ring(...center(p), 9, 7, colors[t.type], 2, false);
    }
    if (info.point !== undefined) {
      const [a, b] = center(info.point);
      tiles.ring(a, b, t.blast * 70, t.blast * 57, colors[t.type], 3, false);
    }
  }
  // Mark the current route, including the preview of a planned placement.
  function previewPhases(g, path, door) {
    for (const p of g.wave.roster) {
      if (p.entry !== undefined && p.entry !== door) continue;
      if (p.key === 'F') {
        const middle = (path.length - 1) / 2;
        const [a, b] = center(path[Math.floor(middle)]);
        const [c, d] = center(path[Math.ceil(middle)]);
        const u = (a + c) / 2,
          v = (b + d) / 2;
        tiles.ring(u, v, 26, 22, '#ffbe5e', 3, true);
        tiles.rect(u - 121, v - 54, 242, 26, '#0b211df7');
        tiles.text(u, v - 41, 'Hatches above half health', 16, '#ffe29b', 'center', true);
      }
      if (!['r', 'R', 't', 'T', 'C', 'v', 'V'].includes(p.key)) continue;
      let straight = 0;
      for (let i = 1; i < path.length - 1; i++) {
        const bend = path[i] - path[i - 1] !== path[i + 1] - path[i];
        straight = bend ? 0 : straight + 1;
        if (p.key === 'r' || p.key === 'R') {
          if (straight !== 4) continue;
          let last = i + 1;
          while (
            last < path.length - 1 &&
            last < i + Math.round(p.speed * (p.sprint ?? 1.4) * 1.5) &&
            path[last + 1] - path[last] === path[i + 1] - path[i]
          )
            last++;
          tiles.line([center(path[i]), center(path[last])], '#ff915e', 5);
        } else {
          if (!bend) continue;
          const tint = p.key === 't' || p.key === 'T' ? '#6deadf' : '#da9cff';
          tiles.ring(...center(path[i]), 19, 16, tint, 3, true);
        }
        if (!p.boss) break;
      }
    }
  }

  function obstacles(ids, water) {
    // A wide painting can cover two adjacent blocked plots. Use the small
    // pieces at bends, on vertical banks and on scattered custom maps.
    const pending = new Set(ids);
    let variant = 0;
    for (const id of ids) {
      if (!pending.delete(id)) continue;
      const [a, b] = center(id);
      const left = pending.has(id - 1);
      const next = left ? id - 1 : id + 1;
      const cover = habitat.cover(x(id), y(id));
      tiles.save();
      const depth = pending.has(next) ? Math.min(cover, habitat.cover(x(next), y(next))) : cover;
      tiles.opacity(1 - depth);
      if (pending.delete(next)) {
        const mid = a + (left ? -35 : 35);
        tiles.stamp(shadow, mid + 8, b + 18, 174, 118, false);
        if (water) tiles.terrain(landscape.water[variant], mid, b - 3, 167, 80);
        else tiles.terrain(landscape.ruin[variant], mid, b - 10, 170, 88);
        variant = 1 - variant;
      } else {
        const { rocks, ponds } = landscape;
        const kind = water ? ponds[id % ponds.length] : rocks[(x(id) * 3 + y(id)) % rocks.length];
        const size = water ? 88 : (kind === 42 ? 96 : 78) + (id % 7);
        tiles.stamp(shadow, a + 8, b + 14, 105, 174, false);
        tiles.sprite(kind, a, water ? b - 2 : b + 25 - size * 0.42, size, id % 5 === 0);
        if (kind === 43) tiles.glow(a, b - 13, 46, '#93ecff5c');
      }
      tiles.restore();
    }
  }

  function drawPlots(p, plots) {
    p.outline(X(-0.5), Y(-0.5), width * 70, height * 57, '#fff0bd66', 1);
    for (const [id, path] of plots) {
      if (!path) continue;
      const [a, b] = center(id);
      p.stamp(plot, a, b, 77, 62, false);
    }
  }

  let lastPaths, lastDoor, lastGuide, lastPlots, lastTint;
  let cascadeTop = 241;
  // Preview the same path and placements as the Bud under the pointer.
  function mutationGuide(garden, paths, extra, target, previewForm) {
    for (const card of garden.picks) {
      if (card.id === 'moon') {
        for (const path of paths) {
          const i = (path.length - 1) / 2;
          const [a, b] = center(path[Math.floor(i)]);
          const [c, d] = center(path[Math.ceil(i)]);
          tiles.sprite(card.icon, (a + c) / 2, (b + d) / 2 - 15, 32);
        }
      }
      if (card.id === 'ring') {
        const rings = extra === undefined ? garden.rings : garden.ringsFor(extra);
        for (const ring of rings) {
          const [a, b] = center(ring.id);
          tiles.ring(a, b, 25, 20, '#eabfff', 3, true);
          tiles.sprite(card.icon, a, b, 37);
          // Avoid covering a dense maze in overlapping circles.
          if (rings.length === 1 || surrounding[ring.id].includes(extra ?? target?.id))
            tiles.ring(a, b, ring.radius * 70, ring.radius * 57, '#d296ffce', 2, true);
        }
      }
      if (card.id === 'mirror' && (extra !== undefined || target)) {
        const id = garden.opposite(extra ?? target.id);
        const type = extra !== undefined ? 0 : target.type || previewForm;
        const [a, b] = center(id);
        tiles.opacity(0.55);
        range({ id, type, range: target?.type === type ? target.range : stats(type).range });
        tiles.sprite(Thornkeep.towers[type].sprite, a, b - 8, 58, true);
        tiles.opacity(1);
      }
    }
  }
  function paint(g, hover, selected, previewForm = 0) {
    tiles.clear();
    if (habitat.changed(g)) lastPaths = null;
    habitat.ground(g);
    const planning = g.phase === 'plan';
    // With tower details open, clicking an empty square only dismisses the card.
    if (selected !== -1 && g.previews.has(hover)) hover = -1;
    const draft = g.planner;
    const heat = draft.mode === 'heat' ? draft.heatmap() : null;
    const spot = heat?.entries.get(hover);
    const placement = !draft.mode && g.placement(hover);
    const preview = placement && !placement.error && g.previews.get(hover);
    const paths = spot?.paths || (draft.mode && draft.paths) || preview || g.paths;
    const door = g.map.entrances.indexOf(hover);
    // The heatmap sits between the plots and paving. Otherwise all three
    // static elements (tint, plots and route) can share the trail canvas.
    const plots = planning || g.phase === 'pause' ? g.previews : null;
    const tint = heat ? '' : g.map.tint + '11';
    if (heat) {
      tiles.rect(0, 0, W, H, g.map.tint + '11');
      if (plots) drawPlots(tiles, plots);
      for (const [id, info] of heat.entries) {
        const [a, b] = center(id);
        const ratio = heat.max ? info.score / heat.max : 0;
        const color =
          ratio > 0.8 ? '#ffdb69' : ratio > 0.55 ? '#86e6a3' : ratio > 0.25 ? '#48cdb6' : '#446778';
        tiles.rect(a - 32, b - 25, 64, 50, color + (ratio ? '85' : '41'));
        if (ratio) tiles.rect(a - 29, b + 20, 58 * ratio, 4, color);
      }
    }
    const guide = g.phase !== 'fight' || !!preview || door !== -1;
    // Most hover positions keep the same route. Reuse its transparent layer.
    if (
      lastPaths !== paths ||
      lastDoor !== door ||
      lastGuide !== guide ||
      lastPlots !== plots ||
      lastTint !== tint
    ) {
      pathInk.clear(tint);
      if (!heat && plots) drawPlots(pathInk, plots);
      paths.forEach((path, i) => {
        if (door !== i) lane(pathInk, path, door === -1 ? 1 : 0.2, guide);
      });
      if (door !== -1) lane(pathInk, paths[door], 1, true);
      lastPaths = paths;
      lastDoor = door;
      lastGuide = guide;
      lastPlots = plots;
      lastTint = tint;
    }
    tiles.overlay(pathInk);
    if (planning)
      paths.forEach((path, i) => {
        if (door === -1 || door === i) previewPhases(g, path, i);
      });
    obstacles(g.map.water, true);
    obstacles(g.map.stone, false);
    if (g.garden?.spirits) {
      for (const id of g.map.water) habitat.detail(0, x(id), y(id), X(x(id)), Y(y(id)), 82);
      for (const id of g.map.stone) habitat.detail(1, x(id), y(id), X(x(id)), Y(y(id)) - 6, 74);
      for (const path of paths) {
        for (let i = 2; i < path.length - 2; i++) {
          const id = path[i];
          if (id % 3 === 0) continue;
          const side = id % 2 ? 24 : -24;
          const vertical = x(id) === x(path[i + 1]);
          habitat.detail(2, x(id), y(id), X(x(id)) + (vertical ? side : 0),
            Y(y(id)) + (vertical ? 0 : side), 20 + id % 10, id % 2 === 0);
        }
      }
    }
    const [u, v] = center(g.map.gate);
    // On maps with an eastern nest or burrow, spray starts below the roots.
    cascadeTop = u > X(width) && v < 390 ? Math.max(241, v + 68) : 241;
    tiles.stamp(shadow, u + 8, v + 33, 161, 220, false);
    tiles.sprite(landscape.nest, u, v + 8, y(g.map.gate) < 0 || y(g.map.gate) >= height ? 96 : 151);
    tiles.glow(u, v, 110, landscape.glow);
    if (planning) edge(tiles, edgeTile(g.map.gate), '#ffdc96ba', 2);
    g.map.entrances.forEach((id, i) => {
      const [a, b] = center(id);
      const side = x(id) < 0 || x(id) >= width;
      if (a > X(width) && b < 390) cascadeTop = Math.max(cascadeTop, b + 68);
      tiles.stamp(shadow, a, b + 12, side ? 136 : 90, 193, false);
      tiles.sprite(landscape.burrow, a, b - (side ? 9 : 0), side ? 146 : 98, x(id) >= width);
      if (planning) edge(tiles, edgeTile(id), '#ffdc96ba', 2);
      if (g.blocked.get(hover)?.includes(id)) {
        tiles.glow(a, b, 65, '#fe432bd9');
        edge(tiles, edgeTile(id), '#ffb9a2', 4);
      }
      if (g.map.entrances.length > 1) {
        const labelX = side ? a : a + 45,
          labelY = side ? b + 34 : b;
        tiles.oval(labelX, labelY, 17, 17, '#171912ed');
        tiles.ring(labelX, labelY, 17, 17, '#c2a265', 1.5, false);
        tiles.text(labelX, labelY, String.fromCharCode(65 + i), 21, '#ffdc96', 'center', true);
      }
    });
    const target = g.plants.get(selected) || g.plants.get(hover);
    if (planning && !draft.mode && g.garden)
      mutationGuide(g.garden, paths, preview ? hover : undefined, target, previewForm);
    if (spot) {
      opportunity(hover, heat.t, spot);
      edge(tiles, hover, '#fff3ba', 4);
    } else if (target && !draft.mode && !preview) {
      if (!target.type && previewForm) {
        const t = Object.assign({ type: previewForm }, stats(previewForm));
        opportunity(target.id, t, g.planner.preview(target.id, t));
      } else range(target);
    }
    for (const t of g.plants.values()) {
      for (const n of surrounding[t.id]) if (n > t.id && g.plants.has(n)) hedge(t, g.plants.get(n));
    }
    // Planting order is a game rule. Sort only the painted copy, then put
    // upgrade jewels above any leaves spilling over from the next row.
    const plants = Array.from(g.plants.values()).sort((a, b) => a.id - b.id);
    if (previewForm && target && !target.type && target.id === selected) {
      // The chooser can stay open during a wave. Only replace the portrait
      // in this paint, leaving the firing plant and its stats alone.
      plants[plants.indexOf(target)] = Object.assign({}, target, { type: previewForm });
    }
    blossoms.length = 0;
    for (const t of plants) tower(t, selected);
    for (const t of plants)
      if (t.level) tiles.sprite(firstRank + t.level - 1, X(t.x), Y(t.y) + 14, 50);
    if (planning) {
      for (const id of draft.cells) {
        const [a, b] = center(id);
        edge(tiles, id, draft.paths ? '#78eaff' : '#ff9878', 2);
        tiles.opacity(0.5);
        tiles.sprite(0, a, b - 6, 55);
        tiles.opacity(1);
      }
      if (draft.mode === 'draw' && g.previews.has(hover))
        edge(tiles, hover, draft.cells.has(hover) ? '#ffac85' : '#c1faff', 4);
    }
    if (placement) {
      const [a, b] = center(hover);
      if (preview) {
        range({ id: hover, type: 0, range: stats(0).range });
        tiles.rect(a - 33, b - 26, 66, 52, '#53fad43d');
        edge(tiles, hover, '#bbffeb', 4);
        tiles.opacity(0.78);
        tiles.sprite(0, a, b + plantOffset(62), 62);
        tiles.opacity(1);
      } else {
        tiles.rect(a - 33, b - 26, 66, 52, '#621e19db');
        edge(tiles, hover, '#ff9282', 4);
        for (const sign of [-1, 1])
          tiles.line(
            [
              [a - 11, b - 11 * sign],
              [a + 11, b + 11 * sign],
            ],
            '#fff0d6',
            5
          );
      }
    }
  }

  function effect(kind, origin, end, value) {
    // A swarm bursting at one spot makes one larger spray of sparks.
    let delay = kind === 'thunder' ? (value || 0) * 0.045 : 0;
    if (kind === 'kill' || kind === 'blast' || kind === 'bloom' || kind === 'frost' || kind === 'venom' || kind === 'thorns') {
      const radius = kind === 'kill' || kind === 'bloom' ? 38 : (value || 1) * 55;
      const area = effects.find((f) => f.kind === kind && f.age < 0.16 &&
        Math.hypot(f.a - X(origin.x), f.b - Y(origin.y)) < radius);
      if (area) {
        if (kind === 'kill') area.count = Math.min(6, area.count + 1);
        else if (value) area.value = Math.max(area.value, value);
        return;
      }
      if (kind === 'bloom') {
        const previous = effects.filter((f) => f.kind === kind && f.age <= 0).length;
        delay = Math.min(previous, 5) * 0.045;
      }
    }
    if (effects.length >= 100) effects.shift();
    const times = {
      shot: 0.15,
      thunder: 0.24,
      bite: 0.34,
      focus: 0.29,
      thorns: 0.32,
      shell: value,
      blast: 0.35,
      venom: 0.3,
      frost: 0.42,
      bloom: 0.45,
      kill: 0.39,
      defeat: 0.95,
      leak: 0.8,
      grow: 0.4,
    };
    // Impacts and later jumps in a lightning chain have no plant at their origin.
    const source = end && origin.type !== undefined ? heart(origin) : null;
    effects.push({
      kind,
      a: source ? source[0] : X(origin.x),
      b: source ? source[1] : Y(origin.y),
      form: source ? origin.type : null,
      u: end && X(end.x),
      v: end && Y(end.y),
      lock: kind === 'focus' ? end : null,
      age: -delay,
      count: 1,
      duration: times[kind],
      value,
    });
  }
  function burst(f, p) {
    const boss = f.kind === 'defeat';
    const size = boss ? 155 : 35 + 7 * f.count;
    const radius = size * (1 - (1 - p) ** 3);
    const cy = f.b - 9;
    ctx.glow(f.a, cy, size * (1.3 - p), boss ? '#fff1aaee' : '#ffc356b0');
    const core = size * (1.6 - 3 * p);
    if (p < 0.45) ctx.stamp(flash, f.a, cy, core, core, false);
    if (boss || f.count > 1)
      ctx.ring(f.a, cy, radius, radius * 0.78, '#ffe1a3b8', 1 + 4 * (1 - p), false);
    for (let i = 0; i < (boss ? 24 : 5 + f.count); i++) {
      const angle = i * 2.4 + f.a;
      const d = radius * (0.65 + (i % 4) * 0.14);
      const x = f.a + d * Math.cos(angle);
      const y = cy + d * Math.sin(angle) * 0.75 - size * 2 * p * (1 - p);
      const w = (boss ? 42 : 23) * (1 - p * 0.65);
      if (boss && i % 2 === 0)
        ctx.line([[x - w * Math.cos(angle), y - w * Math.sin(angle)], [x, y]], '#ffda8877', 2);
      ctx.stamp(i % 3 ? firefly : glint, x, y, w, w, false);
    }
    if (boss) {
      for (let i = -2; i <= 2; i++) {
        const x = f.a + p * (i * 82 + 17 * Math.sin(14 * p + i));
        const y = cy - p * (210 - 47 * Math.abs(i)) + 8 * Math.cos(12 * p + i);
        const w = (60 - 9 * Math.abs(i)) * Math.sin(Math.PI * p);
        ctx.glow(x, y, 42, '#aaffefad');
        ctx.stamp(butterfly + (Math.floor(31 * p) + 2 * i + 7) % 7, x, y, w, w * 0.85, false);
      }
    }
  }
  function animate(f) {
    const { a, b, u, v, kind, value } = f;
    const p = f.age / f.duration;
    ctx.opacity(Math.min(1, 2 * (1 - p)));
    if (f.form !== null && p < 0.6 && !f.lock) ctx.sprite(spark + f.form, a, b, 60 * (1 - p / 0.6));
    if (kind === 'thunder') {
      const points = [[a, b]];
      for (let i = 1; i < 7; i++) {
        const x = a + ((u - a) * i) / 7,
          y = b + ((v - b) * i) / 7;
        points.push([x + 8 * Math.sin(i * 4 + p * 13), y + 9 * Math.cos(i * 3 - p * 11)]);
      }
      points.push([u, v]);
      ctx.line(points, '#28afff60', 12);
      ctx.line(points, colors[10], 5);
      ctx.line(points, '#ffffff', 2);
      ctx.stamp(glint, u, v, 74, 74, false);
    } else if (kind === 'bite') {
      const gap = 22 * Math.max(0, 1 - 3 * p);
      const pull = Math.max(0, (p * 3 - 1) / 2);
      const x = u + (a - u) * pull,
        y = v + (b - v) * pull;
      const size = 68 - pull * 27;
      ctx.sprite(upperJaw, x, y - gap - 3, size);
      ctx.sprite(lowerJaw, x, y + gap + 3, size);
    } else if (kind === 'shot' || kind === 'shell') {
      const shell = kind === 'shell',
        color = shell ? '#ff8b42' : colors[value];
      const dx = a + (u - a) * p,
        dy = b + (v - b) * p - (shell ? Math.sin(p * Math.PI) * 95 : 0);
      const tail = Math.max(0, p - (shell ? 0.06 : 0.25));
      const tx = a + (u - a) * tail;
      const ty = b + (v - b) * tail - (shell ? Math.sin(tail * Math.PI) * 95 : 0);
      ctx.line(
        [
          [tx, ty],
          [dx, dy],
        ],
        color + 'b8',
        shell ? 5 : 2.5
      );
      if (value === 12)
        ctx.line(
          [
            [a, b],
            [dx, dy],
          ],
          '#ffae5077',
          2
        );
      ctx.sprite(spark + (shell ? 3 : value), dx, dy, shell ? 66 : value === 9 ? 46 : 36);
    } else if (kind === 'thorns') {
      const rise = Math.sin(Math.PI * Math.sqrt(p));
      ctx.sprite(spark + 4, a, b + 8 - rise * 12, 72 * rise);
    } else if (kind === 'focus') {
      const pts = [[a, b], [X(f.lock.x), Y(f.lock.y)]];
      ctx.line(pts, '#ffb63139', 7 + 12 * value);
      ctx.line(pts, '#ffb631', 2.2 + 3.8 * value);
      ctx.line(pts, '#fffee0', 1 + 1.5 * value);
      ctx.sprite(spark + 2, a, b, 49 + 32 * value);
      ctx.sprite(spark + 2, ...pts[1], 30 + 26 * value);
    } else if (kind === 'leak') {
      ctx.glow(a, b, 215, '#ff382094');
      ctx.text(a - 38, b + 37 - 32 * p, '−' + value, 30, '#fff5d5', 'left', true);
    } else if (kind === 'kill' || kind === 'defeat') {
      burst(f, p);
    } else {
      const area = kind === 'blast' || kind === 'bloom' || kind === 'frost';
      const r = (area ? value * 70 : 43) * Math.sqrt(p);
      ctx.sprite(bursts[kind], a, b, r * 2.1);
      if (area) {
        const color = kind === 'blast' ? '#ff9148' : colors[kind === 'frost' ? 6 : 7];
        ctx.glow(a, b, r + 20, color + '88');
        ctx.ring(a, b, r, r * 0.81, color + 'c0', 2 * (1 - p) + 1, false);
        if (kind === 'bloom') {
          for (let i = 0; i < 7; i++) {
            const angle = i * 2 * Math.PI / 7 + p;
            ctx.sprite(spark + 7, a + r * Math.cos(angle), b + r * 0.81 * Math.sin(angle), 34 * (1 - p));
          }
        }
      }
    }
    ctx.opacity(1);
  }
  function foliage(id, x, y, size, angle, flip) {
    air.save();
    air.translate(x, y);
    air.rotate(angle);
    air.sprite(id, flip ? -size / 2 : size / 2, -size / 2, size, flip);
    air.restore();
  }
  function shimmer({ type, u, v }, t) {
    const pulse = Math.sin(t * Math.PI) ** 2;
    if (pulse < 0.04) return;
    if (type === 5) {
      // A bead of sap gathers at the lowest fruit and falls to the roots.
      air.sprite(spark + type, u, v + 12 + 19 * Math.max(0, 2 * t - 1) ** 2, 22 * pulse);
    } else if (type === 8) {
      const a = 2 * Math.PI * t;
      air.sprite(orbit, u, v, 56 * pulse);
      air.stamp(
        firefly,
        u + 22 * Math.cos(a),
        v + 12 * Math.sin(a) - 6 * Math.cos(a),
        23 * pulse,
        23 * pulse,
        false
      );
    } else if (type === 9 || type === 11) {
      // Trace the crescent or the upper teeth, following the painted curve.
      const a = u + (type === 9 ? -8 + 50 * t : -22 + 41 * t);
      const b = v + (type === 9 ? 15 - 72 * t + 60 * t * t : 3 - 25 * t + 14 * t * t);
      air.stamp(glint, a, b, 26 * pulse, 26 * pulse, false);
    } else if (type === 3 || type === 7) {
      air.sprite(spark + type, u + 8 * Math.sin(6 * t), v - 23 * t, 23 * pulse);
    } else {
      const flicker = type === 10 ? 1 + 0.21 * Math.sin(28 * t) : 1;
      air.sprite(spark + type, u, v, 34 * pulse * flicker);
    }
  }
  function clearing(now, g) {
    // A gust reaches the far bank a little later. Keep the roots pinned.
    const breeze = Math.sin(now * 0.92) + 0.43 * Math.sin(now * 2.1);
    const { branch, grass, cascade } = landscape;
    foliage(branch, -45, 154, 179, 0.055 * breeze, false);
    foliage(branch, 1703, 125, 152, 0.067 * Math.sin(now - 1.6), true);
    const garden = landscape.id === 'moonveil';
    if (garden) {
      // The lilies already frame the lower corners. Light their stamens
      // and the small blossom under the shaft of moonlight in succession.
      const left = 51 + 16 * Math.sin(now * 1.35);
      const right = 54 + 19 * Math.sin(now * 1.35 - 1.8);
      air.stamp(firefly, 93, 837, left, left, false);
      air.stamp(firefly, 1546, 832, right, right, false);
      air.stamp(firefly, 90, 313, 72 - left * 0.55, 72 - left * 0.55, false);
    } else {
      foliage(grass, -19, 987, 164, 0.07 * breeze, false);
      foliage(branch, 1696, 985, 187, 0.08 * Math.sin(now - 1.1), true);
    }
    // A brief wave of light passes from flower to flower. Keep its cost
    // bounded even on a custom map with nearly every plot occupied.
    const groups = Math.min(7, Math.ceil(blossoms.length / 4));
    for (let i = 0; i < groups; i++) {
      const phase = now * 0.77 + i * 0.618;
      const index = i + groups * (Math.floor(phase) % Math.ceil((blossoms.length - i) / groups));
      shimmer(blossoms[index], phase % 1);
    }
    // A small flock crosses the valley in the distance, below the canopy.
    const crossing = (now * 0.051 + 0.29) % 1;
    air.opacity(Math.min(0.82, crossing * 6, (1 - crossing) * 6));
    for (let i = 0; i < 5; i++) {
      const t = now * 1.4 + i * 2.4;
      const a = (garden ? 635 + crossing * 455 : 432 + crossing * 795) - 23 * i + 6 * Math.sin(t);
      const b = 75 + Math.sin(t * 0.57) * 8 + (i % 3) * 11 - crossing * 45;
      const size = 23 - i * 2;
      air.stamp(swallow + Math.floor((now * 18 + i * 1.7) % 10), a, b, size, size, false);
    }
    air.opacity(1);
    // Sheets of spray accelerate over the lip and dissolve into the pool.
    if (cascade && cascadeTop < 310) {
      for (let i = 0; i < 7; i++) {
        const t = (now * 1.6 + i * 0.38) % 1;
        const drop = cascadeTop + t * t * (310 - cascadeTop);
        air.stamp(mist, cascade + ((i * 13) % 31) - t * 9, drop, 3 + (i % 3), 9 + t * 28, false);
      }
      air.stamp(mist, cascade - 2 + breeze * 6, 310, 93, 30 + breeze * 5, false);
    }
    for (const id of g.map.water) {
      if (g.garden?.spirits?.owner({ x: x(id), y: y(id) })?.kind === 0) continue;
      const a = X(x(id)),
        b = Y(y(id)) + 2;
      const t = (id * 0.37 + now * 0.54) % 1;
      air.opacity(1 - t);
      air.stamp(ripple, a, b, 5 + t * 43, 3 + t * 20, false);
      const gleam = 8 + 7 * Math.cos(id + now * 3);
      air.stamp(landscape.id === 'eclipse' ? firefly : glint, a + 8, b - 2, gleam, gleam, false);
    }
    air.opacity(1);
    for (const id of g.map.entrances) {
      const pulse = 21 + 9 * Math.sin(now * 1.9 + id);
      air.stamp(firefly, X(x(id)), Y(y(id)) + 4, pulse, pulse, false);
    }
    const [u, v] = center(g.map.gate);
    const lift = Math.round(3.5 + 3.5 * Math.sin(now * 1.8 + 0.6 * Math.sin(now)));
    const edgeNest = y(g.map.gate) < 0 || y(g.map.gate) >= height;
    air.stamp(moth + lift * 2, u, v - (edgeNest ? 5 : 13), edgeNest ? 112 : 205, edgeNest ? 64 : 118, false);
    if (g.hp < 0.35 * g.maxHp) air.glow(u, v + 5, 96 + 15 * Math.cos(now), '#ff351779');
    if (landscape.id === 'eclipse') {
      // Hot cinders lift from both banks and cool as the wind carries them in.
      for (let i = 0; i < 16; i++) {
        const t = (now * (0.13 + (i % 4) * 0.027) + i * 0.382) % 1;
        const drift = 122 * t + 23 * Math.sin(i + t * 12);
        const a = i % 2 ? 1570 - drift : 87 + drift;
        const b = 941 - ((i * 317) % 650) - 276 * t;
        air.opacity(Math.min(1, 10 * t, 3 * (1 - t)));
        air.stamp(firefly, a, b, 13 - t * 7, 23 - t * 12, false);
      }
      air.opacity(1);
      return;
    }
    if (garden) {
      // Shallow fog drifts over the foot of the falls and the near bank.
      for (let i = 0; i < 3; i++) {
        const phase = i * 2.4 + now * 0.38;
        air.opacity(0.28 + 0.12 * Math.cos(phase));
        air.stamp(mist, 171 + i * 689 + 66 * Math.sin(phase), i === 2 ? 334 : 815 + 12 * i, 255, 36, false);
      }
      air.opacity(1);
    } else {
      fallingLeaves(now);
    }
    for (let i = 0; i < 3; i++) {
      const t = now * 0.68 + i * 2.2;
      const a = 265 + 548 * i + 99 * Math.cos(t) + 19 * Math.sin(3 * t);
      const b = (i === 1 ? 807 : 146) + 51 * Math.sin(2 * t) + 5 * Math.sin(9 * t);
      air.stamp(butterfly + Math.floor((now * 34 + i * 3) % 7), a, b, 20, 17, false);
    }
  }
  function fallingLeaves(now) {
    for (let i = 0; i < 8; i++) {
      const t = (now * (0.079 + (i % 3) * 0.013) + i * 0.38) % 1;
      const turn = t * 19 + i;
      const a = ((i * 217) % 1410) + 185 * t + 38 * Math.sin(turn * 0.7);
      const b = (i % 3) * 184 + 415 * t + 10 * Math.cos(turn * 1.4);
      air.opacity(Math.min(0.88, 6 * t, 5 * (1 - t)));
      air.stamp(leaf, a, b, 5 + 15 * Math.abs(Math.cos(turn)), 17, Math.sin(turn) < 0);
    }
    air.opacity(1);
  }
  let lastMap,
    lastAirFrame = -1;
  function ambience(now, g) {
    // The browser keeps slow scenery on its own canvas. Native paints onto
    // the window each time, so it always redraws both layers.
    if (air !== ctx) {
      ctx.clear();
      const frame = Math.floor(now * 20);
      if (g === lastMap && frame === lastAirFrame) return;
      lastMap = g;
      lastAirFrame = frame;
    }
    air.clear();
    if (g) clearing(now, g);
    const night = landscape.id === 'moonveil';
    for (const m of motes) {
      const size = 17 + 13 * Math.sin(m.phase + now * 1.4);
      const a = m.x + 39 * Math.sin(m.phase + now * 0.58);
      const b = m.y + 26 * Math.cos(m.phase + now * 0.8);
      const cool = landscape.id !== 'eclipse' && m.phase % 5 < (night ? 3 : 1.5);
      air.stamp(cool ? spore : firefly, a, b, size, size, false);
    }
  }
  function phaseLabel(e) {
    if (e.charging) return 'Charge ×' + (1 + 2.5 * e.rush).toFixed(1);
    if (e.roots > 0) return 'Rooted';
    if (e.healing) return 'Healing';
    if (e.rest > 0) return 'Rest';
    if (e.dash > 0) return 'Sprint';
    if (e.leap > 0) return 'Leap';
    if (e.key === 'b' && e.transformed) return 'Unarmored';
    if (e.key === 'k' && e.transformed) return 'Brood';
    if (e.key === 'F' && !e.hatched) return e.life > e.hp / 2 ? 'Clutch' : 'Clutch broken';
    return '';
  }

  const badges = {
    frightened: '←', volatile: '!', charged: 67, soulbound: '∞', burning: 65,
    haunted: 68, cursed: 62, bleeding: 66, marked: '+',
  };
  function gardenFrame(g) {
    const garden = g.garden;
    if (!g.active) return;
    for (const ring of garden.rings) {
      const u = X(ring.x), v = Y(ring.y);
      ctx.ring(u, v, 25, 20, '#eabfff', 2, true);
      ctx.sprite(62, u, v, 32);
    }
    for (const [tile, fire] of garden.fx.trails) {
      const [x, y] = tile.split(',').map(Number);
      ctx.opacity(Math.min(1, fire.duration));
      ctx.oval(X(x), Y(y) + 9, 36, 16, '#eb542265');
      ctx.line([[X(x) - 18, Y(y) + 10], [X(x), Y(y) + 4], [X(x) + 18, Y(y) + 8]], '#ffa040', 3);
    }
    for (const t of garden.mirrors.values()) {
      const age = g.elapsed - t.flash;
      if (age >= 0.35) continue;
      ctx.opacity(0.45 * (1 - age / 0.35));
      ctx.sprite(Thornkeep.towers[t.type].sprite, X(t.x), Y(t.y) - 8, 58, true);
    }
    ctx.opacity(0.6);
    for (const ghost of garden.ghosts) {
      ctx.glow(X(ghost.x), Y(ghost.y), 37, '#8efbff');
      ctx.sprite(ghost.sprite, X(ghost.x), Y(ghost.y) - 13, 51, true);
    }
    ctx.opacity(1);
  }
  function frame(g, now, dt, fraction = 1, realTime = dt) {
    ambience(now, g);
    for (const t of g.plants.values()) {
      if (!t.digest || t.cd <= 0 || !g.active) continue;
      const [a, b] = center(t.id);
      ctx.rect(a - 19, b + 23, 38, 6, '#07130d');
      ctx.rect(a - 18, b + 24, 36 * (1 - t.cd / t.digest), 4, colors[11]);
    }
    if (g.garden) gardenFrame(g);
    habitat.inhabitants(g);
    for (const s of g.shells) {
      if (s.mirror) continue;
      ctx.oval(X(s.x), Y(s.y), s.blast * 70, s.blast * 57, '#ff73301e');
      ctx.ring(X(s.x), Y(s.y), s.blast * 70, s.blast * 57, '#ffab70ce', 2, true);
    }
    for (const id of g.silk.keys()) {
      ctx.stamp(silk, X(x(id)), Y(y(id)), 82, 66, !!(id % 2));
    }
    for (let i = effects.length - 1; i >= 0; i--) {
      const f = effects[i];
      // Keep short chains and the final flight legible even at 4×.
      const flourish = f.kind === 'defeat' || f.kind === 'kill' || f.kind === 'bloom' || f.kind === 'thunder';
      f.age += flourish && dt > 0 ? realTime : dt;
      if (f.age >= f.duration) effects.splice(i, 1);
      else if (f.age >= 0) animate(f);
    }
    let previous, previousX, previousY;
    for (const e of g.enemies) {
      if (e.life <= 0) continue;
      const fly = e.key === 'f';
      // Returning bosses use their unique portraits and their family's stride.
      const variant = e.sprite >= 36;
      const row = (variant ? Thornkeep.species[e.key].sprite : e.sprite) - 16;
      const s = unitSize[row];
      const back = 1 - fraction;
      const age = Math.max(0, e.age - back * Thornkeep.step);
      const travel = e.traveled - back * (e.traveled - (e.prevTraveled ?? e.traveled));
      let u = X(e.x - back * (e.x - (e.prevX ?? e.x)));
      let v = Y(e.y - back * (e.y - (e.prevY ?? e.y)));
      // Round a bend by at most five pixels. The simulation keeps its exact
      // lane and targeting coordinates even if the player edits it mid-stride.
      const along = e.walked - (e.traveled - travel);
      const corner = Math.round(along);
      const ease = 0.28 - Math.abs(along - corner);
      if (ease > 0 && corner > 0 && corner + 1 < e.path.length && !e.decoy) {
        const from = e.path[corner - 1],
          at = e.path[corner],
          to = e.path[corner + 1];
        if (at - from !== to - at) {
          const offset = (ease * ease) / 1.12;
          u += 70 * offset * (x(from) + x(to) - 2 * x(at));
          v += 57 * offset * (y(from) + y(to) - 2 * y(at));
        }
      }
      if (fly) {
        const angle = e.index * 2.4 + 0.53 * Math.sin(age * 2 + e.index);
        const spread = Math.min(1, age * 2);
        u += Math.cos(angle) * (12 + e.index) * spread;
        v += Math.sin(angle) * (10 + e.index) * spread;
      }
      if (e.key === 'A') {
        if (previous && previous.index + 1 === e.index)
          ctx.line(
            [
              [previousX, previousY],
              [u, v],
            ],
            '#e87649',
            6
          );
        previous = e;
        previousX = u;
        previousY = v;
      }
      if (e.key === 's' || e.key === 'S') {
        const radius = e.boss ? 3 : 2;
        ctx.oval(u, v, 70 * radius, 57 * radius, '#92f5af18');
        ctx.ring(u, v, 70 * radius, 57 * radius, '#adffb595', 2, true);
      }
      if (Thornkeep.enemy.shield(g, e)) ctx.stamp(shield, u, v, 67, 55, false);
      if (!e.decoy && g.flowerAt(e)) ctx.sprite(orbit, u, v + 6, s * 1.05);
      if (e.riding) ctx.ring(u, v + 6, 22, 14, '#dda1ff', 2, true);
      if (e.decoy) ctx.opacity(0.44);
      if (e.slow || e.poisonTime) ctx.stamp(e.slow ? chill : poison, u, v, s * 1.2, s * 1.2, false);
      // Frightened enemies can backtrack beyond their most recent reroute.
      const cycles = stride[row] ? Math.abs(travel) / stride[row] : age * (fly ? 7 : 4) + (e.index || 0) * 0.37;
      // Route cells differ by one on horizontal segments and a full row
      // on vertical ones. Each view shares the same phase through a turn.
      const base = (row === 10 && e.index ? 0 : row) * 16;
      const pose =
        Math.abs(e.facing) === 1
          ? base + (Math.floor(cycles * 16) % 16)
          : 368 + base + (e.facing > 0 ? 8 : 0) + (Math.floor(cycles * 8) % 8);
      let lift = 0;
      if (fly || e.key === 'F') {
        lift = 7 + 4 * Math.sin(age * 5 + (e.index || 0));
      } else if (e.key === 't' || e.key === 'T') {
        const t = e.leap > 0 ? Math.min(1, (e.leap + back * Thornkeep.step) / 0.36) : 0;
        lift = s * 2.2 * t * (1 - t);
        ctx.stamp(shadow, u, v + s * 0.24, s - lift * 0.6, s * 1.5, false);
      }
      if (variant && !(e.key === 'A' && e.index)) {
        const rise = stride[row] ? 4 * Math.abs(Math.sin(cycles * Math.PI * 2)) : 0;
        ctx.stamp(shadow, u, v + s * 0.26, s, s, false);
        ctx.sprite(e.sprite, u, v - 6 - lift - rise, s * 1.12, e.facing === -1);
      } else ctx.stamp(pose, u, v - 6 - lift, s * 1.12, s * 1.12, e.facing === -1);
      if (e.decoy) {
        ctx.opacity(1);
        continue;
      }
      const phase = phaseLabel(e);
      if (phase) {
        const color = e.healing ? '#84ffc0' : e.rest > 0 ? '#fff1ac' : '#ffcb91';
        const labelY = v + s * 0.43;
        const half = phase.length * 4.6 + 6;
        ctx.rect(u - half, labelY - 10, half * 2, 20, '#101825e8');
        ctx.text(u, labelY, phase, 14, color, 'center', true);
      }
      for (let j = 0; j < e.plates; j++)
        ctx.oval(u + (j - ((e.crystals ?? 3) - 1) / 2) * 12, v - s * 0.38 - 21, 4, 5, '#d5a5ff');
      if (g.garden) {
        const status = g.garden.fx.active.get(e);
        if (status) {
          const id = Object.keys(badges).find((key) => status.has(key));
          if (id) {
            const mark = badges[id];
            ctx.oval(u + 27, v + 7, 11, 11, '#081415ee');
            if (typeof mark === 'number') ctx.sprite(mark, u + 27, v + 7, 23);
            else ctx.text(u + 27, v + 7, mark, 17, '#ffecb7', 'center', true);
          }
        }
      }
      if (e.slowTime > 0) {
        ctx.opacity(Math.min(1, e.slowTime * 2));
        ctx.stamp(frost, u, v + 7, s, s, false);
        ctx.opacity(1);
      }
      if (fly || (!e.boss && e.life === e.hp)) continue;
      const top = v - lift - s * 0.38 - 11;
      if (e.hit > 0.02) {
        const size = (e.boss ? 50 : 28) + 270 * e.hit;
        ctx.stamp(e.poisonTime ? sting : flash, u, v - lift - 8, size, size, false);
      }
      const bar = e.boss ? 62 : 38;
      ctx.rect(u - bar / 2 - 1, top - 1.5, bar + 2, 6, '#101421f5');
      ctx.rect(
        u - bar / 2,
        top,
        (bar * e.life) / e.hp,
        3,
        e.poisonTime ? '#b8ea43' : e.slow ? '#8beaff' : '#ff7965'
      );
    }
  }
  return {
    paint,
    needsPaint: habitat.changed,
    frame,
    ambience,
    pick,
    effect,
    get celebrating() {
      return effects.some((f) => f.kind === 'defeat');
    },
    center,
    get landscape() {
      return landscape;
    },
    nextLandscape() {
      return landscapes[(landscapes.indexOf(landscape) + 1) % landscapes.length].id;
    },
    setLandscape(id) {
      const next = landscapes.find((item) => item.id === id) || defaultLandscape;
      if (next === landscape) return;
      landscape = next;
      lastPaths = null;
      lastAirFrame = -1;
    },
    invalidateTrail: () => {
      lastPaths = null;
    },
    clear: () => {
      effects.length = 0;
    },
  };
}

// A 500 × 260 view of the opening routes, using the same terrain and paths as play.
function previewMap(p, map, left = 0, top = 0, landscape = defaultLandscape) {
  const { x, y, routes } = Thornkeep;
  const point = (id) => [left + 71.5 + x(id) * 21, top + 35 + y(id) * 19];
  p.vista(landscape.id, left, top, 500, 260);
  p.rect(left, top, 500, 260, '#03131c5c');
  p.rect(left + 61, top + 25.5, 378, 209, map.tint + '33');
  p.outline(left + 61, top + 25.5, 378, 209, '#ffde994d', 1);
  for (const id of map.build) p.oval(...point(id), 1.5, 1.5, '#d4f5ff66');
  for (const id of map.water) p.sprite(landscape.ponds[0], ...point(id), 32);
  for (const id of map.stone) p.sprite(landscape.rocks[0], ...point(id), 31);
  for (const route of routes(map, new Set())) {
    p.line(route.map(point), '#622e0a', 6);
    p.line(route.map(point), '#ffe699', 3, true);
  }
  for (const id of map.entrances) {
    p.glow(...point(id), 29, '#ff7244cc');
    p.sprite(landscape.burrow, ...point(id), 39);
  }
  p.glow(...point(map.gate), 36, '#ffc868cc');
  p.nest(...point(map.gate), 62);
}

// Finished-wave layout. Planning edits and live enemies never leak into this view.
function performanceMap(p, map, report, left, top, target, landscape = defaultLandscape) {
  const { x, y, towers } = Thornkeep;
  const point = (id) => [left + 102 + x(id) * 38, top + 58 + y(id) * 36];
  p.vista(landscape.id, left, top, 850, 476);
  p.rect(left, top, 850, 476, '#04171dcc');
  for (const id of map.build) p.oval(...point(id), 2, 2, '#c2efd842');
  for (const id of map.water) p.sprite(landscape.ponds[0], ...point(id), 46);
  for (const id of map.stone) p.sprite(landscape.rocks[0], ...point(id), 46);
  for (const path of report.book.paths) p.line(path.map(point), '#8eaa9675', 3);
  for (const id of report.book.reached) p.oval(...point(id), 4, 4, '#ffdb91');
  for (const id of map.entrances) p.sprite(landscape.burrow, ...point(id), 48);
  p.nest(...point(map.gate), 56);
  const selected = report.selected;
  if (selected) {
    // Mark covered tiles so edges and whole-map ranges stay inside the panel.
    for (const id of Thornkeep.field) {
      const [u, v] = point(id);
      if (Statistics.covers(selected, id)) p.rect(u - 18, v - 17, 36, 34, '#87e7d52b');
    }
  }
  for (const row of report.places) {
    const [a, b] = point(row.id);
    const ratio = report.peak ? row[report.metric] / report.peak : 0;
    const color = ratio > 0.75 ? '#ffdb69' : ratio > 0.4 ? '#92edaa' : ratio ? '#48cdb6' : '#546975';
    p.rect(a - 18, b - 16, 36, 32, color + (ratio ? '99' : '48'));
    p.sprite(towers[row.type].sprite, a, b - 2, 32);
    if (ratio) p.rect(a - 17, b + 12, Math.max(2, 34 * ratio), 4, color);
    if (target?.(a, b, row)) p.outline(a - 19, b - 17, 38, 34, '#fff3cb', 3);
  }
  // Draw the marker last so adjacent towers never hide it on the small map.
  if (selected) {
    const [a, b] = point(selected.id);
    p.outline(a - 19, b - 18, 38, 36, '#061310', 9);
    p.outline(a - 19, b - 18, 38, 36, '#fff3cb', 5);
    p.line([[a - 9, b - 37], [a, b - 28], [a + 9, b - 37]], '#fff3cb', 6);
  }
}
