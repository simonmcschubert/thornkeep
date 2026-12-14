// Browser drawing backend for the shared clearing and combat effects.
const spriteSheets = [
  { sheet: 'mutations', first: 60, cols: 3, rows: 3 },
  { sheet: 'spirits', first: 56, cols: 2, rows: 2 },
  { sheet: 'bosses', first: 36, cols: 5, rows: 4 },
  { sheet: 'enemies', first: 20, cols: 4, rows: 4 },
  { sheet: 'towers', first: 16, cols: 2, rows: 2 },
  { sheet: 'grove', first: 0, cols: 4, rows: 4 },
];
function spriteFrame(id) {
  const { sheet, first, cols, rows } = spriteSheets.find((s) => id >= s.first);
  const index = id - first;
  return { sheet, cols, rows, col: index % cols, row: Math.floor(index / cols) };
}
function browserForest(grid, live, sheets, moth) {
  function brush(canvas) {
    const p = canvas.getContext('2d');
    return {
      canvas,
      clear: () => p.clearRect(0, 0, canvas.width, canvas.height),
      save: () => p.save(),
      restore: () => p.restore(),
      translate: (x, y) => p.translate(x, y),
      rotate: (angle) => p.rotate(angle),
      opacity: (alpha) => {
        p.globalAlpha = alpha;
      },
      overlay: (layer) => p.drawImage(layer.canvas, 0, 0),
      rect(x, y, w, h, fill) {
        p.fillStyle = fill;
        p.fillRect(x, y, w, h);
      },
      outline(x, y, w, h, color, weight) {
        p.strokeStyle = color;
        p.lineWidth = weight;
        p.strokeRect(x, y, w, h);
      },
      oval(x, y, rx, ry, color) {
        p.fillStyle = color;
        p.beginPath();
        p.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
        p.fill();
      },
      ring(x, y, rx, ry, color, weight, dashed) {
        p.strokeStyle = color;
        p.lineWidth = weight;
        p.beginPath();
        p.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
        if (dashed) p.setLineDash([6, 7]);
        p.stroke();
        p.setLineDash([]);
      },
      glow(x, y, r, color) {
        const g = p.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, color);
        g.addColorStop(1, color.slice(0, 7) + '00');
        p.fillStyle = g;
        p.fillRect(x - r, y - r, 2 * r, 2 * r);
      },
      line(points, color, weight, lit) {
        p.lineJoin = p.lineCap = 'round';
        p.strokeStyle = color;
        p.lineWidth = weight;
        if (lit) {
          p.shadowColor = '#ffbf4a';
          p.shadowBlur = 10;
        }
        p.beginPath();
        for (const [x, y] of points) p.lineTo(x, y);
        p.stroke();
        p.shadowBlur = 0;
      },
      nest(x, y, width) {
        if (moth.naturalWidth) p.drawImage(moth, x - width / 2, y - width / 3, width, width * 2 / 3);
      },
      sprite(id, x, y, size, flip) {
        const { sheet, cols, rows, col, row } = spriteFrame(id);
        const atlas = sheets[sheet];
        if (!atlas.naturalWidth) return;
        const dx = atlas.naturalWidth / cols,
          dy = atlas.naturalHeight / rows;
        p.save();
        p.translate(x, y);
        if (flip) p.scale(-1, 1);
        p.drawImage(atlas, dx * col, dy * row, dx, dy, -size / 2, -size / 2, size, size);
        p.restore();
      },
      text(x, y, label, size, color, align, bold) {
        p.fillStyle = color;
        p.textAlign = align;
        p.textBaseline = 'middle';
        p.font = (bold ? 'bold ' : '') + size + 'px sans-serif';
        p.fillText(label, x, y);
      },
    };
  }
  const trail = document.createElement('canvas');
  trail.width = grid.width;
  trail.height = grid.height;
  const scene = createForest(brush(grid), brush(live), brush(trail));
  scene.preview = (canvas, map) => previewMap(brush(canvas), map);
  scene.performance = (canvas, map, report, target) =>
    performanceMap(brush(canvas), map, report, 0, 0, target);
  const pick = scene.pick;
  scene.pick = (event, map) => {
    const b = grid.getBoundingClientRect();
    return pick(
      ((event.clientX - b.left) * grid.width) / b.width,
      ((event.clientY - b.top) * grid.height) / b.height,
      map
    );
  };
  return scene;
}
