// Rebuild the shared native and web interface artwork with @napi-rs/canvas.
const { createCanvas, loadImage } = require('@napi-rs/canvas');
const { writeFileSync } = require('node:fs');

function exportArt(name, w, h, draw, quality = 87) {
  const tile = createCanvas(w, h);
  const p = tile.getContext('2d');
  p.imageSmoothingQuality = 'high';
  draw(p);
  // Limit the lossless alpha channel to 16 coverage levels in the offline bundle.
  const pixels = p.getImageData(0, 0, w, h);
  for (let i = 3; i < pixels.data.length; i += 4) pixels.data[i] = Math.round(pixels.data[i] / 17) * 17;
  p.putImageData(pixels, 0, 0);
  writeFileSync('assets/' + name + '.webp', tile.toBuffer('image/webp', quality));
}

async function build() {
  const logo = await loadImage('tools/art/wordmark.webp');
  const trim = await loadImage('tools/art/enamel.webp');
  exportArt('wordmark', 960, 480, (p) => p.drawImage(logo, 0, 0, 960, 480), 85);
  exportArt('corner', 144, 136, (p) => {
    p.drawImage(trim, 24, 875, 356, 336, 0, 0, 144, 136);
    p.clearRect(120, 45, 24, 91);
  });
  exportArt('flourish', 340, 80, (p) => p.drawImage(trim, 330, 970, 594, 140, 0, 0, 340, 80));

  // Keep the leaves and stones intact. Only stretch the unadorned enamel between them.
  function drawPlate(p, [x, y, sw, sh, leaf], w, h, cap) {
    p.drawImage(trim, x, y, leaf, sh, 0, 0, cap, h);
    p.drawImage(trim, x + leaf, y, sw - 2 * leaf, sh, cap, 0, w - 2 * cap, h);
    p.drawImage(trim, x + sw - leaf, y, leaf, sh, w - cap, 0, cap, h);
  }
  function plate(name, source, w, h, cap) {
    exportArt(name, w, h, (p) => drawPlate(p, source, w, h, cap));
  }
  const midnight = [20, 371, 1214, 185, 255];
  const jade = [26, 76, 1202, 220, 290];
  plate('frieze', midnight, 1672, 92, 83);
  plate('hint', midnight, 840, 94, 72);
  plate('wings', midnight, 820, 116, 144);
  plate('action', [14, 622, 1226, 204, 280], 464, 110, 75);
  plate('jade', jade, 660, 120, 139);
  exportArt('treasury', 588, 192, (p) => {
    p.translate(0, 14);
    drawPlate(p, jade, 588, 178, 98);
    const shade = p.createLinearGradient(64, 0, 524, 0);
    for (const [stop, ink] of [
      [0, '#00161d00'],
      [0.13, '#03151dd4'],
      [0.5, '#062428bc'],
      [0.87, '#03151dd4'],
      [1, '#00161d00'],
    ])
      shade.addColorStop(stop, ink);
    p.fillStyle = shade;
    p.fillRect(64, 41, 460, 98);
    p.drawImage(trim, 330, 970, 594, 140, 171, -14, 246, 58);
  });
}
build();
