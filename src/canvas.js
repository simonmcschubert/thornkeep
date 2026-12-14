// Browser drawing backend for the shared clearing and combat effects.
const spriteSheets = [
  { sheet: 'habitats', first: 128, cols: 4, rows: 3 },
  { sheet: 'magic', first: 100, cols: 4, rows: 7 },
  { sheet: 'ruins', first: 72, cols: 4, rows: 7 },
  { sheet: 'mutations', first: 60, cols: 3, rows: 3 },
  { sheet: 'spirits', first: 56, cols: 2, rows: 2 },
  { sheet: 'bosses', first: 36, cols: 5, rows: 4 },
  { sheet: 'botany', first: 0, cols: 4, rows: 4 },
];
function spriteFrame(id) {
  // Match Brush::sprite. A portrait is the first frame of the stride.
  if (id >= 16 && id < 36) return { sheet: 'motion', cols: 16, rows: 23, col: 0, row: id - 16 };
  const { sheet, first, cols, rows } = spriteSheets.find((s) => id >= s.first);
  const index = id - first;
  return { sheet, cols, rows, col: index % cols, row: Math.floor(index / cols) };
}
function browserForest(grid, live, sheets, moth, air) {
  let patch, mask;
  function brush(canvas) {
    const p = canvas.getContext('2d');
    // Only the action layer changes every display frame. In a typical wave
    // its marks occupy a narrow strip, and while planning it is often empty.
    const track = canvas === live;
    let left = live.width,
      top = live.height,
      right = 0,
      bottom = 0;
    function mark(x, y, rx, ry) {
      if (!track) return;
      left = Math.min(left, x - rx);
      right = Math.max(right, x + rx);
      top = Math.min(top, y - ry);
      bottom = Math.max(bottom, y + ry);
    }
    return {
      canvas,
      clear(fill) {
        if (fill) {
          p.save();
          p.globalCompositeOperation = 'copy';
          p.fillStyle = fill;
          p.fillRect(0, 0, canvas.width, canvas.height);
          p.restore();
          return;
        }
        if (!track) return p.clearRect(0, 0, grid.width, grid.height);
        if (right <= left) return;
        p.clearRect(
          Math.floor(left) - 1,
          Math.floor(top) - 1,
          Math.ceil(right - left) + 3,
          Math.ceil(bottom - top) + 3
        );
        left = live.width;
        top = live.height;
        right = bottom = 0;
      },
      save: () => p.save(),
      restore: () => p.restore(),
      translate: (x, y) => p.translate(x, y),
      rotate: (angle) => p.rotate(angle),
      opacity: (alpha) => {
        p.globalAlpha = alpha;
      },
      overlay: (layer) => p.drawImage(layer.canvas, 0, 0),
      rect(x, y, w, h, fill) {
        mark(x + w / 2, y + h / 2, w / 2, h / 2);
        p.fillStyle = fill;
        p.fillRect(x, y, w, h);
      },
      outline(x, y, w, h, color, weight) {
        mark(x + w / 2, y + h / 2, w / 2 + weight, h / 2 + weight);
        p.strokeStyle = color;
        p.lineWidth = weight;
        p.strokeRect(x, y, w, h);
      },
      oval(x, y, rx, ry, color) {
        mark(x, y, rx, ry);
        p.fillStyle = color;
        p.beginPath();
        p.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
        p.fill();
      },
      ring(x, y, rx, ry, color, weight, dashed) {
        mark(x, y, rx + weight, ry + weight);
        p.strokeStyle = color;
        p.lineWidth = weight;
        p.beginPath();
        p.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
        if (dashed) p.setLineDash([6, 7]);
        p.stroke();
        p.setLineDash([]);
      },
      glow(x, y, r, color) {
        mark(x, y, r, r);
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
        for (const [x, y] of points) {
          mark(x, y, weight, weight);
          p.lineTo(x, y);
        }
        p.stroke();
        p.shadowBlur = 0;
      },
      terrain(id, x, y, width, height) {
        const image = sheets.court;
        if (!image.naturalWidth) return;
        const w = image.naturalWidth / 2,
          h = image.naturalHeight / 7;
        p.drawImage(
          image,
          (id % 2) * w,
          Math.floor(id / 2) * h,
          w,
          h,
          x - width / 2,
          y - height / 2,
          width,
          height
        );
      },
      vista(name, x, y, w, h) {
        const image = document.getElementById(name);
        if (image.naturalWidth) p.drawImage(image, x, y, w, h);
      },
      nest(x, y, width) {
        mark(x, y, width / 2, width / 3);
        if (moth.naturalWidth) p.drawImage(moth, x - width / 2, y - width / 3, width, (width * 2) / 3);
      },
      stamp(frame, x, y, width, height, flip) {
        mark(x, y, width / 2, height / 2);
        const sheet = frame >= 368 ? sheets.turns : sheets.motion;
        const wide = frame >= 352 && frame < 368;
        if (frame >= 368) frame -= 368;
        const unit = sheet.naturalWidth / 16;
        if (!unit) return;
        if (flip) {
          p.save();
          p.scale(-1, 1);
          x = -x;
        }
        p.drawImage(
          sheet,
          (frame % 16) * unit,
          Math.floor(frame / 16) * unit,
          wide ? unit * 2 : unit,
          unit,
          x - width / 2,
          y - height / 2,
          width,
          height
        );
        if (flip) p.restore();
      },
      spread(kind, buffer, cols, rows) {
        const image = sheets.territories;
        const w = image.naturalWidth / 2, h = image.naturalHeight / 2;
        if (!w) return;
        if (!patch) {
          patch = document.createElement('canvas');
          patch.width = w;
          patch.height = h;
          mask = document.createElement('canvas');
          mask.width = cols;
          mask.height = rows;
        }
        const alpha = new Uint8Array(buffer);
        const m = mask.getContext('2d'), pixels = m.createImageData(cols, rows);
        for (let i = 0; i < alpha.length; i++) pixels.data[i * 4 + 3] = alpha[i];
        m.putImageData(pixels, 0, 0);
        const layer = patch.getContext('2d');
        layer.globalCompositeOperation = 'copy';
        layer.drawImage(image, (kind % 2) * w, Math.floor(kind / 2) * h, w, h, 0, 0, w, h);
        layer.globalCompositeOperation = 'destination-in';
        layer.drawImage(mask, 0, 0, w, h);
        p.drawImage(patch, 0, 0, grid.width, grid.height);
      },
      apparition(frame, x, y, size, angle, projection, flip) {
        const sheet = sheets.apparitions;
        const unit = sheet.naturalWidth / 4;
        if (!unit) return;
        mark(x, y, size * 0.71, size * 0.71 * projection);
        p.save();
        p.translate(x, y);
        p.scale(flip ? -1 : 1, projection);
        p.rotate(angle);
        p.drawImage(sheet, (frame % 4) * unit, Math.floor(frame / 4) * unit, unit, unit,
          -size / 2, -size / 2, size, size);
        p.restore();
      },
      trim(name, x, y, w, h) {
        const image = document.getElementById(name + '-art');
        mark(x + w / 2, y + h / 2, w / 2, h / 2);
        if (image.naturalWidth) p.drawImage(image, x, y, w, h);
      },
      sprite(id, x, y, size, flip) {
        mark(x, y, size / 2, size / 2);
        const { sheet, cols, rows, col, row } = spriteFrame(id);
        const atlas = sheets[sheet];
        if (!atlas.naturalWidth) return;
        const dx = atlas.naturalWidth / cols,
          dy = atlas.naturalHeight / rows;
        if (flip) {
          p.save();
          p.scale(-1, 1);
          x = -x;
        }
        p.drawImage(atlas, dx * col, dy * row, dx, dy, x - size / 2, y - size / 2, size, size);
        if (flip) p.restore();
      },
      text(x, y, label, size, color, align, bold, width, serif) {
        mark(x, y, label.length * size, size);
        p.fillStyle = color;
        p.textAlign = align;
        p.textBaseline = 'middle';
        p.font = (bold ? 'bold ' : '') + size + (serif ? 'px serif' : 'px sans-serif');
        p.fillText(label, x, y);
      },
    };
  }
  const trail = document.createElement('canvas');
  trail.width = grid.width;
  trail.height = grid.height;
  air.getContext('2d').setTransform(air.width / grid.width, 0, 0, air.height / grid.height, 0, 0);
  const scene = createForest(brush(grid), brush(live), brush(trail), brush(air));
  scene.preview = (canvas, map) => previewMap(brush(canvas), map, 0, 0, scene.landscape);
  scene.performance = (canvas, map, report, target) =>
    performanceMap(brush(canvas), map, report, 0, 0, target, scene.landscape);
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
