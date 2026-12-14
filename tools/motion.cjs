// Bake each creature at 16 points through its stride. Only packed textures ship.
// Each piece uses 0–100 local coordinates with six units of padding on all sides.
const { createCanvas, loadImage, Path2D } = require('@napi-rs/canvas');
const fs = require('node:fs');
const N = 104,
  turnSize = 64,
  frames = 16,
  tau = Math.PI * 2;
const sheet = createCanvas(N * frames, N * 23),
  page = sheet.getContext('2d');
const tile = createCanvas(384, 384),
  p = tile.getContext('2d');
const { sin, cos } = Math;
function glow(x, y, rx, ry, ...stops) {
  p.save();
  p.translate(x, y);
  p.scale(rx, ry);
  const g = p.createRadialGradient(0, 0, 0, 0, 0, 1);
  stops.forEach(([at, c]) => g.addColorStop(at, c));
  p.fillStyle = g;
  p.fillRect(-1, -1, 2, 2);
  p.restore();
}
const shadow = (y = 79, w = 49) =>
  glow(50, y, w, 11, [0, '#000808ee'], [0.56, '#000807a0'], [1, '#00060500']);
const aura = (x, y, r, ink) => glow(x, y, r, r, [0, ink + 'cc'], [0.38, ink + '59'], [1, ink + '00']);
function stroke(points, color, w) {
  p.beginPath();
  for (const [x, y] of points) p.lineTo(x, y);
  p.lineWidth = w;
  p.strokeStyle = color;
  p.lineJoin = p.lineCap = 'round';
  p.stroke();
}
function cell(col, row, draw, target = page, size = N) {
  p.resetTransform();
  p.clearRect(0, 0, 384, 384);
  p.save();
  p.scale(384 / 112, 384 / 112);
  p.translate(6, 6);
  draw();
  p.restore();
  target.drawImage(tile, col * size, row * size, size, size);
}
function accents() {
  // Filigree corners on open plots, a shadow, a firefly, cool pollen, a ripple and a reflection.
  cell(0, 20, () => {
    // Every corner contributes one quarter of a gold star at the grid crossing.
    p.strokeStyle = '#fff5cb3a';
    p.lineWidth = 1.2;
    p.strokeRect(0, -1.5, 100, 103);
    for (let i = 0; i < 4; i++) {
      p.save();
      p.translate(i % 2 ? 100 : 0, i < 2 ? -1.5 : 101.5);
      p.scale(i % 2 ? -1 : 1, i < 2 ? 1 : -1);
      p.fillStyle = '#fff0bdb3';
      p.fill(new Path2D('M0 0 H10 Q1 1 0 11Z'));
      p.restore();
    }
  });
  cell(1, 20, () => shadow(50));
  for (let i = 2; i < 4; i++)
    cell(i, 20, () => {
      const c = i === 2 ? '#ffb22b' : '#44fff2';
      glow(
        50,
        50,
        54,
        54,
        [0, '#fffff8'],
        [0.075, '#fffcd7'],
        [0.13, c + 'ef'],
        [0.28, c + '70'],
        [0.62, c + '27'],
        [1, c + '00']
      );
    });
  cell(4, 20, () => {
    glow(
      50,
      50,
      51,
      51,
      [0, '#90efff00'],
      [0.69, '#91fbff1a'],
      [0.84, '#afffff90'],
      [0.88, '#e1ffffee'],
      [0.95, '#54eeff4a'],
      [1, '#52eaff00']
    );
  });
  cell(5, 20, () => {
    aura(50, 50, 52, '#63eeff');
    for (let r = 0; r < 4; r++) {
      p.translate(50, 50);
      p.rotate(Math.PI / 2);
      p.translate(-50, -50);
      p.fillStyle = '#edffff';
      p.fill(new Path2D('M42 50 Q49 42 50 1 Q52 41 58 50Z'));
    }
  });
  cell(6, 20, () => {
    glow(50, 50, 55, 55, [0, '#b1efffa0'], [0.45, '#9adeff66'], [1, '#96ddff00']);
  });
  cell(7, 20, () => {
    const g = p.createLinearGradient(10, 4, 90, 85);
    g.addColorStop(0, '#ffec82');
    g.addColorStop(0.35, '#ff9d26');
    g.addColorStop(0.62, '#ed471a');
    g.addColorStop(1, '#a12018');
    p.fillStyle = g;
    p.fill(
      new Path2D(
        'M49 66 L6 49 23 43 2 14 36 37 37 23 50 0 62 37 95 16 77 48 98 52 65 65 72 79 52 69 26 86 31 65Z'
      )
    );
    stroke(
      [
        [50, 16],
        [50, 64],
        [59, 96],
      ],
      '#ffd178',
      3
    );
    stroke(
      [
        [19, 32],
        [50, 64],
        [81, 33],
      ],
      '#ffb840',
      2
    );
  });

  // Fine spokes span the tile and stay translucent over the direction markers.
  cell(15, 20, () => {
    aura(50, 50, 53, '#984fff');
    const spoke = (j, r) => {
      const t = (j * tau) / 9;
      return [49 + Math.cos(t) * r, 52 + Math.sin(t) * r];
    };
    for (let i = 0; i < 9; i++) {
      stroke([spoke(i, 0), spoke(i, 53)], '#f7e5ffbd', 1.45);
      for (let j = 1; j <= 3; j++) {
        const d = j * 14 + Math.cos(i) * 2;
        stroke(
          [spoke(i, d), spoke(i + 0.5, d * 0.81), spoke(i + 1, j * 14 + Math.cos(i + 1) * 2)],
          '#f0d7ffaf',
          1.5
        );
      }
    }
  });
  for (let i = 0; i < 7; i++)
    cell(8 + i, 20, () => {
      const beat = cos((tau * i) / 7);
      aura(50, 50, 54, '#91fdf2');
      stroke(
        [
          [50, 26],
          [50, 68],
        ],
        '#513e26',
        6
      );
      for (const sign of [-1, 1]) {
        p.save();
        p.translate(50, 45);
        p.scale(sign * (0.63 + 0.38 * beat), 1);
        const shape = new Path2D('M0 0 Q33 -41 44 -34 Q48 -9 24 6 Q35 27 16 32 Q4 27 0 0');
        p.fillStyle = beat < 0 ? '#84caaa' : '#fffad1';
        p.strokeStyle = '#499e9f';
        p.lineWidth = 3;
        p.stroke(shape);
        p.fill(shape);
        stroke(
          [
            [3, 6],
            [38, -25],
          ],
          '#81d4b8',
          1.8
        );
        p.restore();
      }
    });
}
// Small effects that may appear dozens of times in a single wave.
function enchantments() {
  cell(0, 21, () => {
    glow(50, 59, 53, 26, [0, '#a0ffff6e'], [0.76, '#44d5ff9b'], [1, '#54eeff00']);
    p.strokeStyle = '#c9ffffb8';
    p.lineWidth = 2;
    p.beginPath();
    p.ellipse(50, 58, 46, 16, 0, 0, tau);
    p.stroke();
    for (const [x, y, h, angle] of [
      [12, 65, 36, -0.3],
      [24, 72, 22, -0.18],
      [55, 76, 19, 0.2],
      [79, 72, 29, 0.28],
      [87, 61, 43, 0.36],
    ]) {
      p.save();
      p.translate(x, y);
      p.rotate(angle);
      p.scale(h / 40, h / 40);
      for (const [ink, face] of [
        ['#68caff', 'M-4 0 L-7 -26 0 -40 6 -29 4 0Z'],
        ['#f5ffff', 'M-7 -26 L0 -40 1 -21Z'],
        ['#2588c9', 'M1 -21 L6 -29 4 0 0 0Z'],
        ['#c5fcff', 'M-7 -26 L1 -21 -2 -1Z'],
      ]) {
        p.fillStyle = ink;
        p.fill(new Path2D(face));
      }
      p.restore();
    }
  });
  cell(1, 21, () => {
    glow(
      50,
      50,
      55,
      55,
      [0, '#8ef8bb00'],
      [0.61, '#99ffa810'],
      [0.85, '#6dffb588'],
      [0.88, '#dcffce'],
      [0.91, '#6affb7ad'],
      [1, '#6affb700']
    );
    for (let i = 0; i < 4; i++) {
      p.translate(50, 50);
      p.rotate(Math.PI / 2);
      p.translate(-50, -50);
      p.fillStyle = '#ffffcf';
      p.fill(new Path2D('M50 -3 L54 2 50 10 46 2Z'));
    }
  });
  ['#45bcff9f', '#bcff3caa', '#cbff5477', '#fff5b8c5'].forEach((color, i) => {
    cell(2 + i, 21, () => glow(50, 50, 55, 55, [0, color], [1, color.slice(0, 7) + '00']));
  });
  // Swallows alternate fast downstrokes with a long glide over the aqueduct.
  for (let i = 0; i < 10; i++) {
    cell(6 + i, 21, () => {
      p.fillStyle = '#362539';
      p.fill(new Path2D('M44 50 L33 66 48 60 58 61 55 54 62 49 51 46Z'));
      const tip = i < 6 ? 34 * sin((i / 6) * tau) : -8;
      for (const sign of [-1, 1]) {
        p.save();
        p.translate(50, 53);
        p.scale(sign, 1);
        p.fill(
          new Path2D('M-3 -3 Q22 ' + (tip * 0.7 - 17) + ' 54 ' + tip + ' Q25 ' + (tip * 0.6 - 4) + ' 1 5Z')
        );
        p.restore();
      }
    });
  }
}
async function bake() {
  page.imageSmoothingQuality = 'high';
  await require('./creatures.cjs')(p, cell, glow);
  const turns = createCanvas(turnSize * frames, turnSize * 20);
  const target = turns.getContext('2d');
  target.imageSmoothingQuality = 'high';
  await require('./turns.cjs')(p, (col, row, draw) => cell(col, row, draw, target, turnSize), glow);
  for (const [ctx, size] of [
    [page, N],
    [target, turnSize],
  ]) {
    // Quantize only creature opacity. Fully transparent margins and opaque
    // interiors compress efficiently, while fur edges retain soft coverage.
    const actors = ctx.getImageData(0, 0, size * frames, size * 20);
    for (let i = 3; i < actors.data.length; i += 4) {
      const alpha = actors.data[i];
      actors.data[i] = alpha < 16 ? 0 : alpha > 240 ? 255 : Math.round(alpha / 17) * 17;
    }
    ctx.putImageData(actors, 0, 0);
  }
  fs.writeFileSync('assets/turns.webp', turns.toBuffer('image/webp', 80));
  accents();
  enchantments();
  const moth = await loadImage('assets/nest.webp');
  const wings = ['M0 0H49L55 25 43 40 33 65 0 65Z', 'M52 0H100V67H58L61 43 55 31Z'];
  for (let k = 0; k < 8; k++) {
    const lift = k / 7;
    page.save();
    page.translate(2 * N * k + N * 0.16, N * 22 + N * 0.016);
    page.scale(N * 0.0168, N * 0.0145);
    function segment(path, x, angle = 0) {
      page.save();
      page.translate(x, 18);
      page.rotate(angle);
      page.translate(-x, -18);
      page.clip(new Path2D(path));
      page.drawImage(moth, 0, 0, 100, 66.66);
      page.restore();
    }
    segment('M42 0H60L62 30 66 40 62 60 41 60 38 40 40 30Z', 50);
    segment(wings[0], 51, 0.15 * lift);
    segment(wings[1], 55, -0.15 * lift);
    page.restore();
  }
  fs.writeFileSync('assets/motion.webp', sheet.toBuffer('image/webp', 83));
}
bake();
