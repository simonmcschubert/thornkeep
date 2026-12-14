// The art is a single clearing with the playable grid projected onto its ground.
function createForest(tiles, ctx, pathInk) {
  const { cell, edgeTile, x, y, surrounding, width, height, stats } = Thornkeep;
  const X = (c) => 241 + c * 70,
    Y = (r) => 185 + r * 57;
  const center = (id) => [X(x(id)), Y(y(id))];
  const baseBeamWidth = stats(4).beamWidth;
  const colors = [
    '#ffe2ac',
    '#fff4c9',
    '#ffb04a',
    '#ff875b',
    '#72baff',
    '#cafe57',
    '#96eaff',
    '#fc88cd',
    '#ffdd8a',
    '#d791ff',
    '#54dfff',
    '#b6f558',
    '#ffae50',
  ];
  const unitSize = { a: 47, r: 58, s: 68, b: 80, f: 24, n: 61, w: 59, t: 54, v: 58, c: 61, A: 49, k: 105 };
  const W = 1672,
    H = 941;
  const effects = [];
  const motes = Array.from({ length: 44 }, () => [
    Math.random() * W,
    Math.random() * H,
    Math.random() * 6.28,
  ]);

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
    } else if (t.type === 8) {
      for (const id of surrounding[t.id]) edge(tiles, id, colors[8]);
    } else {
      tiles.oval(a, b, t.range * 70, t.range * 57, colors[t.type] + '14');
      tiles.ring(a, b, t.range * 70, t.range * 57, colors[t.type] + 'cf', 2, true);
    }
  }

  function lane(p, path, opacity) {
    p.save();
    p.opacity(opacity);
    const points = path.map(center);
    p.line(points, '#130d06b0', 12);
    p.line(points, '#ffc450', 5, true);
    p.line(points, '#fff6bb', 2.2);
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
        [-6, -9],
        [6, 0],
        [-6, 9],
      ];
      p.line(arrow, '#352609', 9);
      p.line(arrow, '#ffecac', 5);
      p.restore();
    }
    p.restore();
  }
  function tower(t, selected) {
    const [a, b] = center(t.id);
    tiles.oval(a, b + 12, 31, 16, '#07130dbb');
    if (selected === t.id) edge(tiles, t.id, '#ffebac');
    const size = (t.type ? 72 : 62) + t.level * 2;
    if (t.level) tiles.glow(a, b - 5, 39, colors[t.type] + '55');
    tiles.sprite(Thornkeep.towers[t.type].sprite, a, b - 8, size);
    for (let i = 0; i < t.level; i++) {
      const px = a + (i - (t.level - 1) / 2) * 10;
      tiles.oval(px, b + 19, 5, 5, '#121910');
      tiles.oval(px, b + 19, 3.3, 3.3, '#ffda79');
    }
  }
  function hedge(t, other, g) {
    const boosted =
      !!t.haste !== !!other.haste &&
      (!t.solo || g.soloTarget(t) === other) &&
      (!other.solo || g.soloTarget(other) === t);
    if (!boosted && t.x !== other.x && t.y !== other.y) return;
    const [a, b] = center(t.id),
      [u, v] = center(other.id);
    tiles.save();
    tiles.translate(a, b + 9);
    tiles.rotate(Math.atan2(v - b, u - a));
    const len = Math.hypot(u - a, v - b);
    for (let i = 0; i < 2; i++) {
      const points = [];
      for (let j = 0; j <= len; j += 3) points.push([j, Math.sin(j * 0.14 + i * Math.PI) * 5]);
      tiles.line(points, '#120f0a', 8);
      tiles.line(points, i ? '#6a4930' : '#91643e', 3);
      if (boosted) tiles.line(points, colors[8], 2);
      for (let j = 22; j < len - 12; j += 15)
        tiles.line(
          [
            [j, 0],
            [j + 6, i ? -11 : 11],
          ],
          '#a58154',
          3
        );
    }
    tiles.restore();
  }
  function opportunity(id, t, info) {
    range({ id, type: t.type, range: t.range });
    for (const p of info.marks) {
      if (p !== edgeTile(p) || t.type === 8) continue;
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
        tiles.rect(u - 82, v - 54, 164, 26, '#0b211df7');
        tiles.text(u, v - 41, 'Hatch if HP > 50%', 16, '#ffe29b', 'center', true);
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

  function paint(g, hover, selected, previewForm = 0) {
    tiles.clear();
    pathInk.clear();
    tiles.rect(0, 0, W, H, g.map.tint + '20');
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
    if (planning || g.phase === 'pause') {
      tiles.outline(X(-0.5), Y(-0.5), width * 70, height * 57, '#b8deb95e', 2);
      for (const [id, path] of g.previews) {
        if (!path) continue;
        const [a, b] = center(id);
        tiles.rect(a - 33, b - 26, 66, 52, '#c9ffd10a');
        edge(tiles, id, '#e0ffdf51', 1.55);
        for (const i of [-1, 1])
          for (const j of [-1, 1]) {
            tiles.line(
              [
                [a + 25 * i, b + 26 * j],
                [a + 33 * i, b + 26 * j],
                [a + 33 * i, b + 19 * j],
              ],
              '#f5ffe584',
              1.65
            );
          }
      }
    }
    if (heat) {
      for (const [id, info] of heat.entries) {
        const [a, b] = center(id);
        const ratio = heat.max ? info.score / heat.max : 0;
        const color =
          ratio > 0.8 ? '#ffdb69' : ratio > 0.55 ? '#86e6a3' : ratio > 0.25 ? '#48cdb6' : '#446778';
        tiles.rect(a - 32, b - 25, 64, 50, color + (ratio ? '85' : '41'));
        if (ratio) tiles.rect(a - 29, b + 20, 58 * ratio, 4, color);
      }
    }
    paths.forEach((path, i) => {
      if (door !== i) lane(pathInk, path, door === -1 ? 1 : 0.2);
    });
    if (door !== -1) lane(pathInk, paths[door], 1);
    tiles.opacity(g.phase === 'fight' ? 0.38 : 1);
    tiles.overlay(pathInk);
    tiles.opacity(1);
    if (planning)
      paths.forEach((path, i) => {
        if (door === -1 || door === i) previewPhases(g, path, i);
      });
    for (const id of g.map.water) tiles.sprite(10, ...center(id), 78);
    for (const id of g.map.stone) tiles.sprite(9, ...center(id), 77);
    const [u, v] = center(g.map.gate);
    tiles.glow(u, v, 110, '#ffc36480');
    // The top and bottom margins are only one tile deep.
    tiles.nest(u, v, y(g.map.gate) < 0 || y(g.map.gate) >= height ? 96 : 192);
    if (planning) edge(tiles, edgeTile(g.map.gate), '#ffdc96ba', 2);
    g.map.entrances.forEach((id, i) => {
      const [a, b] = center(id);
      const side = x(id) < 0 || x(id) >= width;
      tiles.sprite(11, a, b - (side ? 5 : 0), side ? 112 : 80);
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
      for (const n of surrounding[t.id]) if (n > t.id && g.plants.has(n)) hedge(t, g.plants.get(n), g);
    }
    for (const t of g.plants.values()) tower(t, selected);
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
        tiles.sprite(0, a, b - 9, 62);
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
    if (kind === 'kill') return;
    // Keep distinct attacks readable during a chain of overlapping deaths.
    if (kind === 'blast' || kind === 'bloom' || kind === 'frost' || kind === 'venom') {
      const area = effects.find((f) => f.kind === kind && f.age < 0.16 &&
        Math.hypot(f.a - X(origin.x), f.b - Y(origin.y)) < (value || 1) * 55);
      if (area) {
        if (value) area.value = Math.max(area.value, value);
        return;
      }
    }
    if (effects.length >= 100) effects.shift();
    const times = {
      shot: 0.15,
      thunder: 0.24,
      bite: 0.34,
      focus: 0.29,
      beam: 0.26,
      shell: value,
      blast: 0.35,
      venom: 0.3,
      frost: 0.42,
      bloom: 0.45,
      leak: 0.8,
      grow: 0.4,
    };
    effects.push({
      kind,
      a: X(origin.x),
      b: Y(origin.y),
      u: end && X(end.x),
      v: end && Y(end.y),
      lock: kind === 'focus' ? end : null,
      age: 0,
      duration: times[kind],
      value,
    });
  }
  function animate(f) {
    const { a, b, u, v, kind, value } = f;
    const p = f.age / f.duration;
    ctx.opacity(Math.min(1, 2 * (1 - p)));
    if (kind === 'thunder') {
      const points = [[a, b]];
      for (let i = 1; i < 7; i++) {
        const x = a + ((u - a) * i) / 7, y = b + ((v - b) * i) / 7;
        points.push([x + 8 * Math.sin(i * 4), y + 9 * Math.cos(i * 3)]);
      }
      points.push([u, v]);
      ctx.line(points, '#28afff60', 12);
      ctx.line(points, colors[10], 5);
      ctx.line(points, '#ffffff', 2);
      ctx.glow(u, v, 30, colors[10]);
    } else if (kind === 'bite') {
      const gap = 22 * Math.max(0, 1 - 3 * p);
      const pull = Math.max(0, (p * 3 - 1) / 2);
      const x = u + (a - u) * pull, y = v + (b - v - 18) * pull;
      ctx.glow(x, y, 34, colors[11]);
      for (const sign of [-1, 1]) {
        const jaw = [[x - 18, y], [x, y + sign * (gap + 5)], [x + 18, y]];
        ctx.line(jaw, '#497c23', 8);
        ctx.line(jaw, '#efff9c', 3);
      }
    } else if (kind === 'shot' || kind === 'shell') {
      const shell = kind === 'shell',
        color = shell ? '#ff8b42' : colors[value];
      const dx = a + (u - a) * p,
        dy = b - 24 + (v - b + 24) * p - (shell ? Math.sin(p * Math.PI) * 95 : 0);
      if (value === 12) ctx.line([[a, b - 24], [dx, dy]], '#ffae5077', 2);
      if (value === 9) ctx.ring(dx, dy, 9, 9, color, 3, false);
      if (shell) ctx.glow(dx, dy, 16, color);
      ctx.oval(dx, dy, shell ? 6 : 3, shell ? 6 : 3, '#fff8d3');
    } else if (kind === 'beam' || kind === 'focus') {
      const color = f.lock ? '#ffb631' : '#69bfff';
      const power = f.lock ? value : 1 - p;
      const scale = f.lock ? 1 : value / baseBeamWidth;
      const pts = [[a, b - (f.lock ? 19 : 0)], f.lock ? [X(f.lock.x), Y(f.lock.y)] : [u, v]];
      ctx.line(pts, color + '45', (7 + 14 * power) * scale);
      ctx.line(pts, color, (2.5 + 5 * power) * scale);
      ctx.line(pts, '#fffee0', (1 + 2 * power) * scale);
      ctx.glow(...pts[0], 24 + 14 * power, color + 'c0');
      ctx.glow(...pts[1], 14 + 14 * power, color + 'b0');
    } else if (kind === 'leak') {
      ctx.glow(a, b, 215, '#ff382094');
      ctx.text(a - 38, b + 37 - 32 * p, '−' + value, 30, '#fff5d5', 'left', true);
    } else {
      const color = {
        blast: '#ff9148',
        venom: colors[5],
        frost: colors[6],
        bloom: colors[7],
        grow: '#bdffd7',
      }[kind];
      const area = kind === 'blast' || kind === 'bloom' || kind === 'frost';
      const r = (area ? value * 70 : 36) * Math.sqrt(p);
      ctx.ring(a, b, r, r * 0.81, color, 2 * (1 - p) + 1, false);
      if (kind === 'frost') {
        for (let i = 0; i < 6; i++) {
          const dx = r * Math.cos((i * Math.PI) / 3),
            dy = r * Math.sin((i * Math.PI) / 3);
          const point = (along, side) => [a + dx * along - dy * side, b + (dy * along + dx * side) * 0.81];
          ctx.line([point(0.35, 0), point(1, 0)], '#d5fbff', 2.5);
          ctx.line([point(0.8, -0.15), point(0.62, 0), point(0.8, 0.15)], colors[6], 2);
        }
      }
    }
    ctx.opacity(1);
  }
  function ambience(now, g) {
    ctx.clear();
    if (g) ctx.glow(...center(g.map.gate), 107 + 15 * Math.cos(now), g.hp < 0.35 * g.maxHp ? '#ff351757' : '#ffb03926');
    for (const [u, v, z] of motes) {
      const k = 0.48 + 0.45 * Math.sin(z + now * 1.4);
      ctx.oval(
        u + 16 * Math.sin(z + now * 0.42),
        v + 20 * Math.sin(z + now * 0.28),
        k * 2,
        k * 2,
        '#ffe9a5c9'
      );
    }
  }
  // Ice travels with the enemy and melts just before it speeds up.
  function ice(u, v, size, remaining) {
    ctx.opacity(Math.min(1, remaining * 2));
    ctx.oval(u, v + 10, size * 0.4, 9, '#6dd9ff61');
    ctx.ring(u, v + 10, size * 0.4, 9, '#b8faff', 1.5, false);
    for (let i = -1; i <= 1; i++) {
      const px = u + i * size * 0.29,
        py = v + 18 - 3 * Math.abs(i);
      const tip = [px + i * 5, py - 11 - 5 * Math.abs(i)];
      ctx.line([[px - 3, py], tip, [px + 3, py]], '#3288c6', 4);
      ctx.line([[px - 2, py], tip], '#d7fdff', 2.5);
      ctx.line([[px + 2, py], tip], '#7edcff', 2);
    }
    ctx.opacity(1);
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
  function gardenFrame(g, now) {
    const garden = g.garden;
    for (const ring of garden.rings) {
      const u = X(ring.x), v = Y(ring.y);
      ctx.ring(u, v, 25, 20, '#eabfff', 3, true);
      ctx.sprite(62, u, v, 48);
      if (g.phase === 'plan') ctx.ring(u, v, 175, 142.5, '#d296ff88', 2, true);
    }
    if (!g.active) return;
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
    const spirit = garden.spirits?.visitor;
    if (!spirit) return;
    const u = X(spirit.x), v = Y(spirit.y);
    const color = spirit.warning ? '#ffda8b' : '#b5ffdf';
    const side = v < 440 ? 1 : -1;
    const offset = side * spirit.radius * 57;
    ctx.oval(u, v, spirit.radius * 70, Math.abs(offset), color + '16');
    ctx.ring(u, v, spirit.radius * 70, Math.abs(offset), color, 2.5, spirit.warning);
    const size = spirit.sprite === 58 ? 64 + Math.min(garden.spirits.food, 3) * 12 : 84;
    ctx.sprite(spirit.sprite, u, v + offset + Math.sin(now * 3) * 4, size);
    const y = v + offset + side * 65;
    ctx.rect(u - 99, y - 25, 198, 50, '#071913f0');
    ctx.text(u, y - 10, spirit.title, 16, color, 'center', true);
    ctx.text(u, y + 10, spirit.label, 16, '#fff3d4', 'center', true);
  }
  function frame(g, now, dt) {
    ambience(now, g);
    for (const t of g.plants.values()) {
      if (!t.digest || t.cd <= 0 || !g.active) continue;
      const [a, b] = center(t.id);
      ctx.rect(a - 19, b + 23, 38, 6, '#07130d');
      ctx.rect(a - 18, b + 24, 36 * (1 - t.cd / t.digest), 4, colors[11]);
    }
    if (g.garden) gardenFrame(g, now);
    for (const s of g.shells) {
      if (s.mirror) continue;
      ctx.oval(X(s.x), Y(s.y), s.blast * 70, s.blast * 57, '#ff73301e');
      ctx.ring(X(s.x), Y(s.y), s.blast * 70, s.blast * 57, '#ffab70ce', 2, true);
    }
    for (const id of g.silk.keys()) {
      const [u, v] = center(id);
      ctx.oval(u, v, 36, 29, '#d787ff38');
      for (const n of [-1, 1])
        ctx.line(
          [
            [u - 24, v + 15 * n],
            [u + 24, v - 15 * n],
          ],
          '#e6beffbb',
          2
        );
    }
    for (let i = effects.length - 1; i >= 0; i--) {
      const f = effects[i];
      f.age += dt;
      if (f.age >= f.duration) effects.splice(i, 1);
      else animate(f);
    }
    const bars = [];
    let previous;
    for (const e of g.enemies) {
      if (e.life <= 0) continue;
      const fly = e.key === 'f';
      const angle = e.index * 2.4;
      const u = X(e.x) + (fly ? Math.cos(angle) * (12 + e.index) : 0),
        v = Y(e.y) + (fly ? Math.sin(angle) * (10 + e.index) : 0),
        s = unitSize[e.key] || 92;
      if (e.key === 'A') {
        if (previous && previous.index + 1 === e.index)
          ctx.line(
            [
              [X(previous.x), Y(previous.y)],
              [u, v],
            ],
            '#e87649',
            6
          );
        previous = e;
      }
      if (e.key === 's' || e.key === 'S') {
        const radius = e.boss ? 3 : 2;
        ctx.oval(u, v, 70 * radius, 57 * radius, '#92f5af18');
        ctx.ring(u, v, 70 * radius, 57 * radius, '#adffb595', 2, true);
      }
      if (Thornkeep.enemy.shield(g, e)) ctx.ring(u, v, 28, 23, '#adffb5', 3, false);
      if (e.riding) ctx.ring(u, v + 6, 22, 14, '#dda1ff', 2, true);
      if (e.decoy) ctx.opacity(0.44);
      if (!fly) ctx.oval(u, v + 9, s * 0.4, 9, '#0b0706a0');
      ctx.glow(
        u,
        v,
        s * 0.6,
        e.slow ? '#45bcff9f' : e.poisonTime ? '#bcff3caa' : fly ? '#ffd65eae' : '#ae290957'
      );
      const sprite = e.key === 'A' && e.index ? 12 : e.sprite;
      ctx.sprite(sprite, u, v - 6, s, e.facing === -1);
      if (e.decoy) {
        ctx.opacity(1);
        continue;
      }
      const phase = phaseLabel(e);
      if (phase) {
        const color = e.healing ? '#84ffc0' : e.rest > 0 ? '#fff1ac' : '#ff9258';
        ctx.ring(u, v + 5, s * 0.46, s * 0.24, color, 3, true);
        ctx.text(u, v + s * 0.44, phase, 16, color, 'center', true);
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
      if (e.slowTime > 0) ice(u, v, s, e.slowTime);
      if (fly) continue;
      const top = v - s * 0.38 - 11;
      bars.push([u, top, e]);
    }
    for (const [u, top, e] of bars) {
      ctx.rect(u - 22, top - 2, 44, 9, '#0c100feb');
      ctx.rect(u - 20, top, (40 * e.life) / e.hp, 5,
        e.poisonTime ? '#b8ea43' : e.slow ? '#8beaff' : '#ff7965');
    }
  }
  return {
    paint,
    frame,
    ambience,
    pick,
    effect,
    center,
    clear: () => {
      effects.length = 0;
    },
  };
}

// A 500 × 260 view of the opening routes, using the same terrain and paths as play.
function previewMap(p, map, left = 0, top = 0) {
  const { x, y, routes } = Thornkeep;
  const point = (id) => [left + 71.5 + x(id) * 21, top + 35 + y(id) * 19];
  p.rect(left, top, 500, 260, '#091b17');
  p.rect(left, top, 500, 260, map.tint + '77');
  p.outline(left + 61, top + 25.5, 378, 209, '#b8deb95e', 1);
  for (const id of map.build) p.oval(...point(id), 2, 2, '#c2efd842');
  for (const id of map.water) p.sprite(10, ...point(id), 32);
  for (const id of map.stone) p.sprite(9, ...point(id), 31);
  for (const route of routes(map, new Set())) p.line(route.map(point), '#ffdb91', 3, true);
  for (const id of map.entrances) p.sprite(11, ...point(id), 34);
  p.glow(...point(map.gate), 30, '#ffc868aa');
  p.nest(...point(map.gate), 52);
}

// Finished-wave layout. Planning edits and live enemies never leak into this view.
function performanceMap(p, map, report, left, top, target) {
  const { x, y, surrounding, towers } = Thornkeep;
  const point = (id) => [left + 102 + x(id) * 38, top + 58 + y(id) * 36];
  p.rect(left, top, 850, 476, '#091b17');
  p.rect(left, top, 850, 476, map.tint + '55');
  for (const id of map.build) p.oval(...point(id), 2, 2, '#c2efd842');
  for (const id of map.water) p.sprite(10, ...point(id), 46);
  for (const id of map.stone) p.sprite(9, ...point(id), 46);
  for (const path of report.book.paths) p.line(path.map(point), '#8eaa9675', 3);
  for (const id of report.book.reached) p.oval(...point(id), 4, 4, '#ffdb91');
  for (const id of map.entrances) p.sprite(11, ...point(id), 48);
  p.nest(...point(map.gate), 56);
  const selected = report.selected;
  if (selected) {
    // Mark covered tiles so edges and whole-map ranges stay inside the panel.
    for (const id of Thornkeep.field) {
      const [u, v] = point(id);
      const covered =
        selected.type === 8
          ? surrounding[selected.id].includes(id)
          : Math.hypot(x(id) - x(selected.id), y(id) - y(selected.id)) <= selected.range;
      if (covered) p.rect(u - 18, v - 17, 36, 34, '#87e7d52b');
    }
  }
  for (const row of report.places) {
    const [a, b] = point(row.id);
    const ratio = report.peak ? row[report.metric] / report.peak : 0;
    const color = ratio > 0.75 ? '#ffdb69' : ratio > 0.4 ? '#92edaa' : ratio ? '#48cdb6' : '#546975';
    p.rect(a - 18, b - 16, 36, 32, color + (ratio ? '99' : '48'));
    p.sprite(towers[row.type].sprite, a, b - 2, 32);
    if (ratio) p.rect(a - 17, b + 12, Math.max(2, 34 * ratio), 4, color);
    const over = target(a, b, row);
    if (over || selected === row) p.outline(a - 19, b - 17, 38, 34, '#fff3cb', 3);
  }
}
