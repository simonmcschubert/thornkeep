// The art is a single clearing with the playable grid projected onto its ground.
const Forest = (() => {
  const { cell, x, y, gate, neighbors } = Thornkeep;
  const X = (c) => 174 + c * 70,
    Y = (r) => 155 + r * 57;
  const center = (id) => [X(x(id)), Y(y(id))];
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
  ];
  const unitSize = { a: 47, r: 58, s: 68, b: 80, k: 105 };
  const W = 1672,
    H = 941;
  const grid = document.querySelector('#ground');
  const live = document.querySelector('#action');
  const atlas = document.querySelector('#grove');
  const tiles = grid.getContext('2d'),
    ctx = live.getContext('2d');
  const trail = document.createElement('canvas');
  trail.width = W;
  trail.height = H;
  const pathInk = trail.getContext('2d');
  const effects = [];
  const motes = Array.from({ length: 44 }, () => [
    Math.random() * W,
    Math.random() * H,
    Math.random() * 6.28,
  ]);

  function pick(event) {
    const b = grid.getBoundingClientRect();
    const c = Math.round((((event.clientX - b.left) * W) / b.width - X(0)) / 70);
    const r = Math.round((((event.clientY - b.top) * H) / b.height - Y(0)) / 57);
    return c >= 0 && c < 19 && r >= 0 && r < 12 ? cell(c, r) : -1;
  }
  function ellipse(p, a, b, rx, ry, fill) {
    p.fillStyle = fill;
    p.beginPath();
    p.ellipse(a, b, rx, ry, 0, 0, Math.PI * 2);
    p.fill();
  }
  function glow(p, a, b, r, color) {
    const g = p.createRadialGradient(a, b, 0, a, b, r);
    g.addColorStop(0, color);
    g.addColorStop(1, color.slice(0, 7) + '00');
    p.fillStyle = g;
    p.fillRect(a - r, b - r, r * 2, r * 2);
  }
  function stroke(p, points, color, w) {
    p.strokeStyle = color;
    p.lineWidth = w;
    p.beginPath();
    for (const [a, b] of points) p.lineTo(a, b);
    p.stroke();
  }
  function piece(p, sprite, a, b, size, flip = false) {
    if (!atlas.naturalWidth) return;
    const dx = atlas.naturalWidth / 4,
      dy = atlas.naturalHeight / 4;
    p.save();
    p.translate(a, b);
    if (flip) p.scale(-1, 1);
    p.drawImage(
      atlas,
      dx * (sprite % 4),
      dy * Math.floor(sprite / 4),
      dx,
      dy,
      -size / 2,
      -size / 2,
      size,
      size
    );
    p.restore();
  }
  function edge(p, at, color, weight = 3) {
    const [a, b] = center(at);
    p.strokeStyle = color;
    p.lineWidth = weight;
    p.strokeRect(a - 33, b - 26, 66, 52);
  }
  function range(t) {
    const [a, b] = center(t.id);
    tiles.fillStyle = colors[t.type] + '14';
    tiles.strokeStyle = colors[t.type] + 'cf';
    tiles.lineWidth = 2;
    if (t.type === 8) {
      for (const id of neighbors[t.id]) edge(tiles, id, colors[8]);
    } else {
      tiles.beginPath();
      tiles.ellipse(a, b, t.range * 70, t.range * 57, 0, 0, Math.PI * 2);
      tiles.fill();
      tiles.setLineDash([6, 7]);
      tiles.stroke();
      tiles.setLineDash([]);
    }
  }

  function lane(p, path, opacity) {
    p.save();
    p.globalAlpha = opacity;
    p.lineJoin = 'round';
    p.lineCap = 'round';
    const points = path.map(center);
    stroke(p, points, '#130d06b0', 12);
    p.shadowColor = '#ffbf4a';
    p.shadowBlur = 10;
    stroke(p, points, '#ffc450', 5);
    p.shadowBlur = 0;
    stroke(p, points, '#fff6bb', 2.2);
    for (let i = 1; i < path.length; i++) {
      const delta = path[i] - path[i - 1];
      if (i % 2 === 0 && path[i + 1] - path[i] === delta) continue;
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
      stroke(p, arrow, '#352609', 9);
      stroke(p, arrow, '#ffecac', 5);
      p.restore();
    }
    p.restore();
  }
  function tower(t, selected) {
    const [a, b] = center(t.id);
    ellipse(tiles, a, b + 12, 31, 16, '#07130dbb');
    if (selected === t.id) edge(tiles, t.id, '#ffebac');
    const size = (t.type ? 72 : 62) + t.level * 2;
    if (t.level) glow(tiles, a, b - 5, 39, colors[t.type] + '55');
    piece(tiles, t.type, a, b - 8, size);
    for (let i = 0; i < t.level; i++) {
      const px = a + (i - (t.level - 1) / 2) * 10;
      ellipse(tiles, px, b + 19, 5, 5, '#121910');
      ellipse(tiles, px, b + 19, 3.3, 3.3, '#ffda79');
    }
  }
  function hedge(t, n) {
    const [a, b] = center(t.id),
      [u, v] = center(n);
    tiles.save();
    tiles.translate(a, b + 9);
    tiles.rotate(Math.atan2(v - b, u - a));
    const len = Math.hypot(u - a, v - b);
    for (let i = 0; i < 2; i++) {
      const points = [];
      for (let j = 0; j <= len; j += 3) points.push([j, Math.sin(j * 0.14 + i * Math.PI) * 5]);
      stroke(tiles, points, '#120f0a', 8);
      stroke(tiles, points, i ? '#6a4930' : '#91643e', 3);
      for (let j = 22; j < len - 12; j += 15)
        stroke(
          tiles,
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
  function paint(g, hover, selected) {
    tiles.clearRect(0, 0, W, H);
    pathInk.clearRect(0, 0, W, H);
    tiles.fillStyle = g.map.tint + '20';
    tiles.fillRect(0, 0, W, H);
    const planning = g.phase === 'plan';
    const preview = planning && g.gold >= Thornkeep.towers[0].cost && g.previews.get(hover);
    const paths = preview || g.paths;
    const door = g.map.entrances.indexOf(hover);
    if (planning) {
      for (const [id, path] of g.previews) {
        if (!path) continue;
        const [a, b] = center(id);
        tiles.fillStyle = '#c9ffd10a';
        tiles.fillRect(a - 33, b - 26, 66, 52);
        edge(tiles, id, '#e0ffdf51', 1.55);
        for (const i of [-1, 1])
          for (const j of [-1, 1]) {
            stroke(
              tiles,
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
    paths.forEach((path, i) => {
      if (door !== i) lane(pathInk, path, door === -1 ? 1 : 0.2);
    });
    if (door !== -1) lane(pathInk, paths[door], 1);
    tiles.globalAlpha = g.phase === 'fight' ? 0.38 : 1;
    tiles.drawImage(trail, 0, 0);
    tiles.globalAlpha = 1;
    for (const id of g.map.water) piece(tiles, 10, ...center(id), 78);
    for (const id of g.map.stone) piece(tiles, 9, ...center(id), 77);
    g.map.entrances.forEach((id, i) => {
      const [a, b] = center(id);
      if (i) piece(tiles, 11, a, b - 9, 86);
      if (planning && g.blocked.get(hover)?.includes(id)) {
        glow(tiles, a, b, 65, '#fe432bd9');
        edge(tiles, id, '#ffb9a2', 4);
      }
      if (g.map.entrances.length > 1) {
        ellipse(tiles, a, b + 13, 17, 17, '#171912ed');
        tiles.font = 'bold 21px sans-serif';
        tiles.fillStyle = '#ffdc96';
        tiles.textAlign = 'center';
        tiles.fillText(String.fromCharCode(65 + i), a, b + 21);
      }
    });
    const target = g.plants.get(hover) || g.plants.get(selected);
    if (target && !preview) range(target);
    for (const t of g.plants.values()) {
      for (const n of neighbors[t.id]) if (n > t.id && g.plants.has(n)) hedge(t, n);
    }
    for (const t of g.plants.values()) tower(t, selected);
    if (planning && g.previews.has(hover)) {
      const [a, b] = center(hover);
      if (preview) {
        range({ id: hover, type: 0, range: Thornkeep.stats(0).range });
        tiles.fillStyle = '#53fad43d';
        tiles.fillRect(a - 33, b - 26, 66, 52);
        edge(tiles, hover, '#bbffeb', 4);
        tiles.globalAlpha = 0.78;
        piece(tiles, 0, a, b - 9, 62);
        tiles.globalAlpha = 1;
      } else {
        tiles.fillStyle = '#621e19db';
        tiles.fillRect(a - 33, b - 26, 66, 52);
        edge(tiles, hover, '#ff9282', 4);
        for (const sign of [-1, 1])
          stroke(
            tiles,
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
    if (effects.length > 220) effects.shift();
    const times = {
      shot: 0.15,
      focus: 0.29,
      beam: 0.18,
      shell: 0.65,
      blast: 0.35,
      bloom: 0.45,
      kill: 0.42,
      leak: 0.8,
      grow: 0.4,
    };
    effects.push({
      kind,
      a: X(origin.x),
      b: Y(origin.y),
      u: end && X(end.x),
      v: end && Y(end.y),
      age: 0,
      duration: times[kind],
      value,
    });
  }
  function animate(f) {
    const { a, b, u, v, kind, value } = f;
    const p = f.age / f.duration;
    ctx.globalAlpha = Math.min(1, 2 * (1 - p));
    if (kind === 'shot' || kind === 'shell') {
      const shell = kind === 'shell',
        color = shell ? '#ff8b42' : colors[value];
      const dx = a + (u - a) * p,
        dy = b - 24 + (v - b + 24) * p - (shell ? Math.sin(p * Math.PI) * 95 : 0);
      glow(ctx, dx, dy, shell ? 20 : 11, color);
      ellipse(ctx, dx, dy, shell ? 6 : 3, shell ? 6 : 3, '#fff8d3');
    } else if (kind === 'beam' || kind === 'focus') {
      const color = kind === 'beam' ? '#69bfff' : '#ffb631';
      const pts = [
        [a, b - (kind === 'beam' ? 0 : 19)],
        [u, v],
      ];
      stroke(ctx, pts, color + '72', 9);
      stroke(ctx, pts, color, 4);
      stroke(ctx, pts, '#fffee0', 1.8);
      glow(ctx, u, v, 18, color + 'b0');
    } else if (kind === 'leak') {
      glow(ctx, a, b, 215, '#ff382094');
      ctx.fillStyle = '#fff5d5';
      ctx.font = 'bold 30px sans-serif';
      ctx.fillText('−' + value, a - 38, b + 47 - 32 * p);
    } else {
      const color = { blast: '#ff9148', bloom: '#ff8bc9', kill: '#ffd068', grow: '#bdffd7' }[kind];
      const r = (kind === 'blast' || kind === 'bloom' ? value * 70 : 36) * Math.sqrt(p);
      glow(ctx, a, b, r + 3, color + '6e');
      if (kind !== 'kill') {
        ctx.strokeStyle = color;
        ctx.lineWidth = 3 * (1 - p) + 1;
        ctx.beginPath();
        ctx.ellipse(a, b, r, r * 0.81, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      for (let i = 0; i < 9; i++) {
        const angle = i * 2.4;
        ellipse(ctx, a + r * Math.cos(angle), b + r * Math.sin(angle) * 0.8 - 18 * p, 2.2, 2.5, color);
      }
    }
    ctx.globalAlpha = 1;
  }
  function frame(g, now, dt) {
    ctx.clearRect(0, 0, W, H);
    const [a, b] = center(gate);
    glow(ctx, a + 40, b - 38, 107 + 15 * Math.cos(now), g.hp < 35 ? '#ff351757' : '#ffb03926');
    for (const [u, v, z] of motes) {
      const k = 0.48 + 0.45 * Math.sin(z + now * 1.4);
      ellipse(
        ctx,
        u + 16 * Math.sin(z + now * 0.42),
        v + 20 * Math.sin(z + now * 0.28),
        k * 2,
        k * 2,
        '#ffe9a5c9'
      );
    }
    for (const e of g.enemies) {
      if (e.life <= 0) continue;
      const u = X(e.x),
        v = Y(e.y),
        s = unitSize[e.key];
      ellipse(ctx, u, v + 9, s * 0.4, 9, '#0b0706a0');
      glow(ctx, u, v, s * 0.6, e.slow ? '#45bcff9f' : e.poisonTime ? '#bcff3caa' : '#ae290957');
      piece(ctx, e.sprite, u, v - 6, s, e.facing === -1);
      const top = v - s * 0.38 - 11;
      if (e.hit > 0.02) glow(ctx, u, v - 8, 20, '#fff5b8c5');
      ctx.fillStyle = '#0c100feb';
      ctx.fillRect(u - 22, top - 2, 44, 9);
      ctx.fillStyle = e.slow ? '#8beaff' : e.poisonTime ? '#b8ea43' : '#ff7965';
      ctx.fillRect(u - 20, top, (40 * e.life) / e.hp, 5);
    }
    for (let i = effects.length - 1; i >= 0; i--) {
      const f = effects[i];
      f.age += dt;
      if (f.age >= f.duration) effects.splice(i, 1);
      else animate(f);
    }
  }
  return {
    paint,
    frame,
    pick,
    effect,
    center,
    clear: () => {
      effects.length = 0;
    },
  };
})();
