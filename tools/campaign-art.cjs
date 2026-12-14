// Keep the full-size source paintings out of the browser update cache.
const { createCanvas, loadImage } = require('@napi-rs/canvas');
const { writeFileSync } = require('node:fs');

async function bake(name, width, quality) {
  const image = await loadImage('tools/art/' + name + '-source.webp');
  const height = Math.round((image.height * width) / image.width);
  const tile = createCanvas(width, height);
  const p = tile.getContext('2d');
  p.imageSmoothingQuality = 'high';
  p.drawImage(image, 0, 0, width, height);
  if (name !== 'terrace') {
    const pixels = p.getImageData(0, 0, width, height);
    for (let i = 3; i < pixels.data.length; i += 4) pixels.data[i] = Math.round(pixels.data[i] / 17) * 17;
    p.putImageData(pixels, 0, 0);
  }
  writeFileSync('assets/' + name + '.webp', tile.toBuffer('image/webp', quality));
}

bake('boss-levels', 5 * 112, 82);
bake('spirits', 2 * 128, 83);
bake('mutations', 3 * 96, 83);
bake('terrace', 1672, 78);
