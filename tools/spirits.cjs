// Cut the two moving parts at their joints. Keep the same registration as
// the portraits so each pose can pivot around a point in the painting.
const { createCanvas, loadImage, Path2D } = require('@napi-rs/canvas');
const { writeFileSync } = require('node:fs');

const parts = [
  // Mantle, tail
  [
    'M-30 -30 H320 L322 75 Q279 147 310 204 Q261 307 180 317 L-30 394 Z',
    'M-30 660 L104 390 Q157 306 251 350 C299 506 423 309 556 416 L660 418 V660 Z',
  ],
  // Left and right wings
  [
    'M-30 -30 H246 L253 204 Q267 233 307 244 L283 304 L252 411 Q200 324 142 381 L115 431 L-30 417 Z',
    'M362 -30 H660 V520 L352 496 Q423 391 449 326 L435 272 L432 231 L448 159 L394 80 Z',
  ],
  // Cap and upper teeth, lower jaw
  [
    'M-30 -30 H660 V222 L502 234 L429 278 L416 337 L318 323 L276 370 L250 336 L121 335 L-30 387 Z',
    'M270 555 L245 404 Q310 359 412 351 L414 456 L395 545 Z',
  ],
  // Front legs
  [
    'M252 243 L188 205 Q124 231 111 359 Q129 537 202 592 Q158 517 167 380 L153 331 L197 246 L237 261 Z',
    'M370 253 L469 204 Q545 229 552 392 L552 447 L487 573 Q528 459 490 334 L469 255 L381 270 Z',
  ],
];

async function bake() {
  const spirits = await loadImage('tools/art/spirits-source.webp');
  const wreaths = await loadImage('tools/art/wreaths-source.webp');
  const size = 192;
  const sheet = createCanvas(size * 4, size * 4);
  const ink = sheet.getContext('2d');
  ink.imageSmoothingQuality = 'high';
  const tile = createCanvas(627, 627);
  const p = tile.getContext('2d');
  for (let i = 0; i < 4; i++) {
    const x = (i % 2) * 627, y = Math.floor(i / 2) * 627;
    const cuts = parts[i].map((path) => new Path2D(path));
    for (let row = 0; row < 4; row++) {
      p.clearRect(0, 0, 627, 627);
      p.save();
      if (row === 3) {
        p.drawImage(wreaths, -x, -y);
        // Feather the rim so that the corners never show as it revolves.
        const rim = p.createRadialGradient(314, 314, 0, 314, 314, 312);
        for (const [at, color] of [[0.56, 'transparent'], [0.74, 'white'], [0.84, 'white'], [1, 'transparent']])
          rim.addColorStop(at, color);
        p.globalCompositeOperation = 'destination-in';
        p.fillStyle = rim;
        p.fillRect(0, 0, 627, 627);
      } else {
        if (row) p.clip(cuts[row - 1]);
        p.drawImage(spirits, -x, -y);
        if (!row) {
          // Leave a little material behind each hinge as it flexes.
          p.globalCompositeOperation = 'destination-out';
          for (const cut of cuts) p.fill(cut);
          p.globalCompositeOperation = 'source-over';
          const paint = p.createPattern(spirits, 'no-repeat');
          paint.setTransform({ a: 1, b: 0, c: 0, d: 1, e: -x, f: -y });
          p.lineWidth = 34;
          p.strokeStyle = paint;
          for (const cut of cuts) p.stroke(cut);
        }
      }
      p.restore();
      ink.drawImage(tile, i * size + 2, row * size + 2, size - 4, size - 4);
    }
  }
  const pixels = ink.getImageData(0, 0, sheet.width, sheet.height);
  for (let i = 3; i < pixels.data.length; i += 4) pixels.data[i] = Math.round(pixels.data[i] / 17) * 17;
  ink.putImageData(pixels, 0, 0);
  writeFileSync('assets/apparitions.webp', sheet.toBuffer('image/webp', 84));
}

bake();
