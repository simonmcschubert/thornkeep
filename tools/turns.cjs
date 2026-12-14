// North and south views for the two vertical directions of a path. Each
// row continues the same stride as the profile, sampled at eight points.
const { loadImage } = require('@napi-rs/canvas');
const { sin, cos, max, abs, PI } = Math;
// Bounding rectangles in reading order on the two turnaround sheets.
const north = [
  [26, 16, 277, 271],
  [332, 6, 543, 277],
  [565, 0, 835, 278],
  [853, 5, 1098, 273],
  [1105, 19, 1400, 272],
  [42, 285, 252, 557],
  [291, 299, 555, 546],
  [564, 294, 833, 539],
  [838, 286, 1098, 562],
  [1104, 296, 1400, 547],
  [37, 568, 257, 826],
  [327, 558, 527, 829],
  [552, 547, 841, 828],
  [854, 569, 1088, 825],
  [1102, 566, 1400, 819],
  [30, 833, 253, 1116],
  [287, 844, 561, 1110],
  [565, 831, 829, 1110],
  [829, 834, 1105, 1113],
  [1110, 849, 1400, 1106],
];
const south = [
  [17, 15, 279, 274],
  [295, 1, 542, 278],
  [555, 1, 841, 281],
  [849, 8, 1098, 272],
  [1104, 26, 1402, 275],
  [11, 276, 268, 538],
  [284, 283, 564, 538],
  [566, 287, 841, 544],
  [841, 274, 1113, 546],
  [1114, 278, 1397, 542],
  [6, 544, 288, 818],
  [289, 543, 555, 822],
  [556, 546, 843, 826],
  [847, 549, 1100, 817],
  [1101, 550, 1402, 819],
  [9, 818, 273, 1116],
  [281, 827, 561, 1118],
  [562, 827, 837, 1113],
  [837, 821, 1114, 1113],
  [1115, 822, 1402, 1114],
];
module.exports = async function turns(p, cell, glow) {
  for (const [view, crops] of [north, south].entries()) {
    const sheet = await loadImage('tools/art/' + (view ? 'south' : 'north') + '.webp');
    for (const [id, [left, top, right, bottom]] of crops.entries()) {
      const kind = id % 10,
        air = kind === 4,
        frog = kind === 7,
        slug = kind === 5;
      const mammal = kind === 1 || kind === 2 || kind === 8;
      const w = right - left,
        h = bottom - top,
        scale = (air ? 99 : frog ? 86 : mammal ? 89 : 91) / max(w, h);
      const foot = air ? 89 : 87;
      // All joints use the same local box, with the creature centred on 50.
      function piece(x, y, width, height, dx, dy, pivotX, pivotY, angle = 0, wing = 1) {
        p.save();
        p.translate(pivotX + dx, pivotY + dy);
        p.rotate(angle);
        p.scale(wing, 1);
        p.translate(-pivotX, -pivotY);
        p.beginPath();
        p.rect(x, y, width, height);
        p.clip();
        p.drawImage(sheet, left, top, w, h, 50 - (w * scale) / 2, foot - h * scale, w * scale, h * scale);
        p.restore();
      }
      for (let k = 0; k < 8; k++)
        cell(view * 8 + k, id, () => {
          const a = (PI * k) / 4;
          const hop = mammal && kind !== 2,
            jump = frog ? max(0, sin(a - 1.42)) : 0;
          const lift = hop
            ? 2.3 * sin(2 * a - 1.64)
            : frog
              ? -4 * jump
              : slug
                ? 0.6 * cos(a)
                : 1.1 * sin(2 * a);
          if (air) {
            const y = view ? 42 : 36;
            const spread = 0.25 + 0.75 * abs(cos(a));
            const beat = 0.19 * sin(a);
            for (const side of [-1, 1]) {
              piece(side < 0 ? 0 : 55, 0, 45, 68, 0, 0, 50 + side * 6, y, side * beat, spread);
            }
            piece(40, 0, 20, 104, 0, 1.35 * sin(a), 50, y);
            piece(24, 62, 52, 40, 0, 1.35 * sin(a), 50, y);
            glow(50, 70, 19, 20, [0, '#ffec6570'], [1, '#ffb90000']);
            return;
          }
          if (!frog) glow(50, foot, 41, 9, [0, '#000212f0'], [0.64, '#00051596'], [1, '#00001000']);
          if (slug || (!view && kind === 8)) {
            // The plume obscures a fox's feet from behind. Its weight follows
            // the hips a fraction of a stride after the shoulders.
            const split = slug ? 72 : 46;
            piece(-1, -1, 102, split + 3, 0, lift, 50, split, sin(a) * (slug ? 0.047 : 0.069));
            piece(-1, split, 102, 55, 0, slug ? 0 : lift, 50, split, sin(a - 0.8) * (slug ? 0.015 : 0.095));
            return;
          }
          const split = mammal ? 66 : frog ? 60 : 62;
          // The shoulders settle over the supporting foot as the other foot
          // swings through. Hind legs lead the forelegs by half a stride.
          for (const side of [-1, 1]) {
            const t = side * (view ? 1 : -1) * cos(a);
            const advance = hop ? sin(a + side * 0.48) : t;
            const reach = frog ? 3 * jump : advance * (hop ? 6 : mammal ? 4.7 : 3.3);
            const bend = frog ? side * jump * 0.16 : (mammal ? 0.1 : 0.155) * advance * side;
            piece(side < 0 ? 0 : 50, split - 5, 50, 49, 0, reach + lift, 50 + side * 14, split, bend);
          }
          piece(0, -1, 100, split + 4, sin(a) * 0.84, lift, 50, split, 0.026 * sin(a));
        });
    }
  }
};
