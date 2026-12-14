// Source cutouts are in catalogue order. Bake at build time so even the
// busiest wave needs only single textured quads for its flowers and magic.
const { createCanvas, loadImage, Path2D } = require('@napi-rs/canvas');
const fs = require('node:fs');
const { sin, cos, PI } = Math;
const tau = PI * 2;
const plants = createCanvas(4 * 208, 4 * 208);
const magic = createCanvas(4 * 112, 7 * 112);
const tile = createCanvas(448, 448);
const p = tile.getContext('2d');
const inks = [
  '#ffcf66',
  '#ffcd46',
  '#ff880a',
  '#ff410b',
  '#ee153a',
  '#b3ff03',
  '#6eeaff',
  '#ff3886',
  '#919cff',
  '#ba31ff',
  '#04eaff',
  '#8ffc2e',
  '#ff5305',
];

function cell(sheet, index, draw) {
  const size = sheet.width / 4;
  p.resetTransform();
  p.clearRect(0, 0, tile.width, tile.height);
  p.save();
  p.scale(tile.width / 100, tile.height / 100);
  p.translate(50, 50);
  draw();
  p.restore();
  const target = sheet.getContext('2d');
  target.imageSmoothingQuality = 'high';
  target.drawImage(tile, (index % 4) * size, Math.floor(index / 4) * size, size, size);
}

function shape(path, fill, line, width = 1) {
  const form = new Path2D(path);
  if (fill) {
    p.fillStyle = fill;
    p.fill(form);
  }
  if (line) {
    p.lineWidth = width;
    p.strokeStyle = line;
    p.stroke(form);
  }
}

function fade(x, y, rx, ry, ...stops) {
  p.save();
  p.translate(x, y);
  p.scale(rx, ry);
  const g = p.createRadialGradient(0, 0, 0, 0, 0, 1);
  stops.forEach(([at, ink]) => g.addColorStop(at, ink));
  p.fillStyle = g;
  p.fillRect(-1, -1, 2, 2);
  p.restore();
}

function star(x, y, r, ink) {
  p.save();
  p.translate(x, y);
  fade(0, 0, r, r, [0, '#ffffff'], [0.11, ink + 'db'], [0.4, ink + '60'], [1, ink + '00']);
  p.scale(r / 10, r / 10);
  shape('M-9 0 Q0 -.5 0 -10 Q0 0 9 0 Q0 0 0 10 Q0 .5 -9 0', '#ffffea');
  p.restore();
}

// Each flash doubles as the light on the plant and the moving seed it casts.
function flare(id) {
  const c = inks[id];
  fade(
    0,
    0,
    48,
    48,
    [0, '#fffede'],
    [0.085, '#ffffff'],
    [0.17, c + 'ed'],
    [0.38, c + '6a'],
    [0.68, c + '21'],
    [1, c + '00']
  );
  if (id === 5 || id === 11) {
    fade(0, 0, 13, 14, [0, '#ebff6b'], [0.55, c], [0.8, '#558911'], [0.94, '#e1ff66'], [1, c + '00']);
    star(-5, -6, 9, c);
  } else if (id === 4) {
    for (let i = -1; i <= 1; i++) {
      p.save();
      p.translate(i * 12, 18);
      p.rotate(i * 0.5);
      shape('M-7 0 Q1 -15 -3 -48 Q9 -28 6 -1Z', '#a81b38', '#590f28', 2);
      shape('M-4 -9 Q1 -24 -3 -48 Q6 -32 3 -16Z', '#fff1c6');
      p.restore();
    }
  } else if (id === 9) {
    shape('M-19 19 Q17 1 -10 -27 C19 -24 30 16 -19 19', '#d178ff', '#ffdbff', 2.4);
    shape('M-19 19 Q23 -3 -10 -27 Q8 2 -19 19', '#fff3ff');
  } else {
    p.save();
    p.rotate(id === 1 ? 0.37 : -0.16);
    for (let i = 0; i < 4; i++) {
      p.rotate(PI / 2);
      const n = id === 8 || id === 6 || id === 10 ? 38 : 28;
      shape('M-5 0 Q-1 -5 0 -' + n + ' Q1 -5 5 0', '#ffffe6eb');
    }
    p.restore();
    fade(0, 0, 10, 10, [0, '#fffefa'], [0.45, '#fffae5'], [1, c + '00']);
  }
  for (let j = 0; j < 6; j++) {
    const a = 2.4 * j + id,
      r = 17 + ((j * 7) % 21);
    star(cos(a) * r, sin(a) * r, j % 2 ? 3 : 6, c);
  }
}

// Light only the cutout. The warm cores and their reflected rim light have
// to read even in a 36px portrait, without flattening the roots.
const highlights = [
  [
    [0, -23, 14],
    [-9, -30, 4],
  ],
  [
    [0, -23, 15],
    [-24, -8, 9],
    [24, -9, 9],
  ],
  [
    [0, -16, 21],
    [14, -3, 6],
  ],
  [
    [1, -10, 20],
    [-28, -24, 8],
    [21, -16, 7],
  ],
  [
    [-10, -9, 14],
    [17, -25, 10],
    [18, 8, 8],
  ],
  [
    [4, -11, 15],
    [-14, -5, 9],
    [20, -3, 9],
  ],
  [
    [0, -10, 23],
    [0, -34, 5],
    [-25, -22, 5],
    [20, 4, 7],
  ],
  [
    [2, -19, 17],
    [-27, 9, 6],
    [24, 12, 6],
  ],
  [
    [0, -10, 14],
    [-24, -15, 6],
  ],
  [
    [-12, -17, 18],
    [29, -28, 7],
    [-18, 14, 5],
  ],
  [
    [0, -24, 23],
    [0, 9, 7],
    [27, -12, 6],
  ],
  [
    [-10, -13, 9],
    [22, -33, 7],
    [-27, 27, 6],
  ],
  [
    [-9, -14, 9],
    [11, -8, 8],
    [31, -24, 6],
  ],
];
function light(id) {
  const c = inks[id];
  p.globalCompositeOperation = 'source-atop';
  for (const [x, y, r] of highlights[id]) {
    fade(x, y, r * 1.6, r * 1.6, [0, '#ffffdd86'], [0.25, c + '49'], [1, c + '00']);
    star(x, y, r * 0.19, c);
  }
}
function gilding(n) {
  const w = n * 8 + 3;
  const gold = p.createLinearGradient(0, -10, 0, 10);
  ['#ffd374', '#fffcc9', '#ca6a19', '#ffdc6c', '#71330b'].forEach((ink, i) => gold.addColorStop(i / 4, ink));
  p.lineJoin = 'round';
  for (const s of [-1, 1]) {
    p.save();
    p.scale(s, 1);
    p.translate(w, 0);
    const reach = 45 - w;
    const vine = 'M-6 7 Q3 10 ' + reach + ' -8 Q4 5 2 -4 L-5 -2Z';
    shape(vine, '#20352b', '#060f12', 6);
    shape(vine, gold, '#844918', 1.3);
    p.restore();
  }
  for (let i = 0; i < n; i++) {
    p.save();
    p.translate((i - (n - 1) / 2) * 16, 1 - Math.abs(i - (n - 1) / 2) * 1.5);
    const gem = 'M0 -10 L9 0 0 10 -9 0Z';
    shape(gem, gold, '#102021', 3);
    shape('M0 -6 L5.3 0 0 6 -5.3 0Z', '#ffd126', '#914708', 1.4);
    shape('M-5 0 L0 -6 5 0 0 2Z', '#ffffea');
    p.restore();
  }
}

function burst(id, c) {
  // Radius in game space is elliptical. Keep the magic inside the marked area.
  p.scale(1, 0.814);
  fade(0, 0, 49, 49, [0, c + '51'], [0.55, c + '26'], [0.82, c + '68'], [1, c + '00']);
  const ice = id === 21,
    petals = id === 20 || id === 22;
  const count = ice ? 6 : petals ? 14 : 28;
  for (let i = 0; i < count; i++) {
    p.rotate(tau / count);
    p.save();
    if (ice) {
      shape(
        'M-1 0 L-2 -20 -10 -26 -2 -23 -8 -33 -1 -26 0 -46 1 -26 8 -33 2 -23 10 -26 2 -20 1 0',
        '#94ecffae',
        '#e8fbff',
        0.65
      );
      shape('M0 -7 V-41 M0 -15 L8 -20 M0 -15 L-8 -20', null, '#ffffff', 0.9);
      star(0, -41, 7, c);
      star(17, -29, 5, c);
    } else if (petals) {
      p.translate(0, -(i % 2 ? 38 : 29));
      p.rotate(i % 2 ? 0.43 : -0.69);
      shape('M0 9 Q-11 -7 -1 -8 Q10 -9 0 9', c + 'e6', '#fff9d8', 0.5);
      shape('M0 8 Q-1 -4 -4 -6 Q-9 -4 0 8', '#fff5dcad');
      star(5, -3, 4, c);
    } else {
      p.translate(0, -(18 + ((i * 19) % 23)));
      shape('M-1 0 L0 -6 1 0 0 10Z', c);
      star(0, -3, i % 4 ? 3 : 7, c);
    }
    p.restore();
  }
  star(0, 0, 16, c);
}

async function bake() {
  const [flowers, trees, tokens, pair] = await Promise.all(
    ['moonblooms.webp', 'wildwood.webp', 'tokens.png', 'bramble-moonflower.webp'].map((f) => loadImage('tools/art/' + f))
  );
  for (let i = 0; i < 13; i++) {
    cell(plants, i, () => {
      if (i === 4 || i === 8) {
        p.drawImage(pair, i === 4 ? 0 : 512, 0, 512, 512, -47, -46, 94, 92);
        light(i);
        return;
      }
      const first = i < 8,
        j = first ? i : i - 8;
      const w = first ? 443.5 : 512;
      // The first sheet's gutter is a few pixels above its midline.
      const y = j < (first ? 4 : 3) ? 0 : first ? 438 : 512;
      // Hawkeye and the hedge touch at a few edge pixels in the source.
      if (i === 12) p.clip(new Path2D('M-50 -50 H50 V-12 L40 0 V18 H50 V50 H-50Z'));
      p.drawImage(
        first ? flowers : trees,
        Math.round((j % (first ? 4 : 3)) * w),
        y,
        Math.floor(w),
        first ? (y ? 438 : 435) : 512,
        -47,
        -46,
        94,
        92
      );
      light(i);
    });
    cell(magic, i, () => flare(i));
  }
  for (let i = 0; i < 3; i++)
    plants.getContext('2d').drawImage(tokens, 224 * i, 0, 224, 224, 208 * (i + 1), 624, 208, 208);
  cell(magic, 13, () => p.drawImage(trees, 1024, 636, 512, 256, -49, -24.5, 98, 49));
  for (let n = 1; n <= 4; n++) cell(magic, 13 + n, () => gilding(n));
  cell(magic, 18, () => {
    const g = p.createLinearGradient(0, -40, 15, 40);
    ['#fff8cd', '#e5ac40', '#815518', '#ffe394'].forEach((c, i) => g.addColorStop(i / 3, c));
    p.lineWidth = 5;
    p.strokeStyle = g;
    p.fillStyle = '#061d1f';
    p.beginPath();
    p.arc(0, 0, 40, 0, tau);
    p.fill();
    p.stroke();
    for (let i = 0; i < 4; i++) {
      p.rotate(PI / 2);
      shape('M-7 40 L0 33 7 40 0 48Z', '#f3c561', '#693617', 1);
      star(0, 40, 7, '#ffce57');
    }
  });
  for (const [i, c] of ['#ff7623', '#f73796', '#7cdeff', '#75ffc3', '#ceff39'].entries())
    cell(magic, 19 + i, () => burst(19 + i, c));
  for (const s of [-1, 1])
    cell(magic, s === -1 ? 24 : 25, () => {
      p.scale(1, s);
      fade(0, -2, 48, 24, [0, '#e1ff67a6'], [1, '#83de0900']);
      shape('M-42 -15 Q0 20 42 -15 Q0 47 -42 -15', '#4e911a', '#dcff64', 1.8);
      shape('M-38 -11 Q0 21 38 -11 Q0 10 -38 -11', '#ff4c42');
      for (let i = -5; i <= 5; i++) {
        p.save();
        p.translate(i * 6, 7 - i * i * 0.58);
        p.rotate(i * 0.09);
        shape('M-2 0 Q-3 -8 2 -14 L2 0Z', '#fffbcc');
        p.restore();
      }
    });
  cell(magic, 26, () => {
    fade(0, 0, 48, 48, [0, '#ffdf67b8'], [0.6, '#ffd16527'], [1, '#ffb93d00']);
    for (let i = 0; i < 3; i++) {
      p.rotate(tau / 3);
      shape('M-36 0 Q-35 -37 2 -39 Q-33 -34 -36 0', '#ffdd67');
      star(2, -39, 9, '#ffde82');
    }
  });
  cell(magic, 27, () => {
    fade(0, 0, 49, 17, [0, '#01050afa'], [0.56, '#01070bbb'], [1, '#05110c00']);
    fade(0, -2, 29, 8, [0, '#000000fc'], [1, '#02080c00']);
  });
  for (const [canvas, name, q] of [
    [plants, 'botany', 91],
    [magic, 'magic', 88],
  ]) {
    const ctx = canvas.getContext('2d'),
      image = ctx.getImageData(0, 0, canvas.width, canvas.height);
    for (let i = 3; i < image.data.length; i += 4) image.data[i] = Math.round(image.data[i] / 8.5) * 8.5;
    ctx.putImageData(image, 0, 0);
    fs.writeFileSync('assets/' + name + '.webp', canvas.toBuffer('image/webp', q));
  }
}
bake();
