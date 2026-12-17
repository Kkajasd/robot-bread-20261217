// The Big Reveal: a 1024x1024 PNG of a tiny earnest kitchen robot,
// dusted head-to-toe in flour, proudly holding its sourdough overhead
// like a trophy. The loaf is hilariously lopsided -- one side a tall
// golden dome, the other slumped and drooping over the board's edge.
// Pure Node stdlib: a small supersampling rasterizer (ellipses,
// polygons, capsules, rounded rects, arcs) plus a PNG encoder over zlib.
import { mkdirSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";

const SS = 2; // supersample factor
const W = 1024 * SS;
const buf = new Uint8Array(W * W * 3);

type RGB = [number, number, number];
const C = {
  wallTop: [250, 231, 199] as RGB,
  wallBot: [244, 205, 164] as RGB,
  arch: [252, 240, 214] as RGB,
  halo: [255, 246, 205] as RGB,
  tile: [233, 196, 156] as RGB,
  counter: [176, 116, 66] as RGB,
  counterDark: [146, 92, 48] as RGB,
  counterTop: [205, 146, 88] as RGB,
  ink: [43, 52, 58] as RGB,
  teal: [64, 168, 164] as RGB,
  tealDark: [35, 110, 112] as RGB,
  tealLight: [126, 205, 196] as RGB,
  face: [255, 248, 230] as RGB,
  coral: [238, 106, 92] as RGB,
  pink: [248, 164, 156] as RGB,
  apron: [255, 252, 244] as RGB,
  apronShade: [232, 224, 205] as RGB,
  flour: [255, 253, 248] as RGB,
  flourShade: [231, 220, 198] as RGB,
  crust: [205, 132, 52] as RGB,
  crustDark: [158, 90, 32] as RGB,
  crustLight: [236, 176, 92] as RGB,
  crumb: [250, 226, 176] as RGB,
  board: [190, 134, 76] as RGB,
  boardDark: [150, 100, 52] as RGB,
  sack: [222, 196, 152] as RGB,
  sackDark: [188, 158, 112] as RGB,
  gold: [244, 190, 72] as RGB,
  steam: [255, 255, 255] as RGB,
  white: [255, 255, 255] as RGB,
};

function px(x: number, y: number, c: RGB) {
  if (x < 0 || y < 0 || x >= W || y >= W) return;
  const i = (y * W + x) * 3;
  buf[i] = c[0]; buf[i + 1] = c[1]; buf[i + 2] = c[2];
}

function rect(x0: number, y0: number, x1: number, y1: number, c: RGB) {
  for (let y = Math.floor(y0 * SS); y < y1 * SS; y++)
    for (let x = Math.floor(x0 * SS); x < x1 * SS; x++) px(x, y, c);
}

function ellipse(cx: number, cy: number, rx: number, ry: number, c: RGB, rot = 0) {
  const cos = Math.cos(rot), sin = Math.sin(rot);
  const R = Math.max(rx, ry) + 2;
  for (let y = Math.floor((cy - R) * SS); y < (cy + R) * SS; y++)
    for (let x = Math.floor((cx - R) * SS); x < (cx + R) * SS; x++) {
      const dx = x / SS - cx, dy = y / SS - cy;
      const u = (dx * cos + dy * sin) / rx, v = (-dx * sin + dy * cos) / ry;
      if (u * u + v * v <= 1) px(x, y, c);
    }
}

function rrect(x0: number, y0: number, x1: number, y1: number, r: number, c: RGB) {
  for (let y = Math.floor(y0 * SS); y < y1 * SS; y++)
    for (let x = Math.floor(x0 * SS); x < x1 * SS; x++) {
      const xx = x / SS, yy = y / SS;
      const qx = Math.max(x0 + r - xx, xx - (x1 - r), 0);
      const qy = Math.max(y0 + r - yy, yy - (y1 - r), 0);
      if (qx * qx + qy * qy <= r * r) px(x, y, c);
    }
}

function poly(pts: [number, number][], c: RGB) {
  const ys = pts.map((p) => p[1]);
  const y0 = Math.floor(Math.min(...ys)), y1 = Math.ceil(Math.max(...ys));
  for (let y = y0 * SS; y < y1 * SS; y++) {
    const yy = y / SS;
    const xs: number[] = [];
    for (let i = 0; i < pts.length; i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length];
      if ((ay <= yy && by > yy) || (by <= yy && ay > yy))
        xs.push(ax + ((yy - ay) / (by - ay)) * (bx - ax));
    }
    xs.sort((a, b) => a - b);
    for (let i = 0; i + 1 < xs.length; i += 2)
      for (let x = Math.floor(xs[i] * SS); x < xs[i + 1] * SS; x++) px(x, y, c);
  }
}

function capsule(x0: number, y0: number, x1: number, y1: number, r: number, c: RGB) {
  const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * SS));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    ellipse(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, r, r, c);
  }
}

// thick arc: centre, radii, angle range in radians, stroke radius
function arc(cx: number, cy: number, rx: number, ry: number,
             a0: number, a1: number, r: number, c: RGB) {
  const steps = Math.max(8, Math.ceil(Math.abs(a1 - a0) * Math.max(rx, ry) * SS));
  for (let i = 0; i <= steps; i++) {
    const a = a0 + ((a1 - a0) * i) / steps;
    ellipse(cx + rx * Math.cos(a), cy + ry * Math.sin(a), r, r, c);
  }
}

// soft flour puff: shaded base, bright lobes
function puff(cx: number, cy: number, s: number) {
  ellipse(cx, cy + 8 * s, 38 * s, 19 * s, C.flourShade);
  ellipse(cx - 26 * s, cy + 2 * s, 23 * s, 16 * s, C.flour);
  ellipse(cx + 26 * s, cy + 2 * s, 23 * s, 16 * s, C.flour);
  ellipse(cx - 7 * s, cy - 10 * s, 25 * s, 19 * s, C.flour);
  ellipse(cx + 15 * s, cy - 6 * s, 20 * s, 15 * s, C.flour);
}

// irregular flour blotch dusted onto a surface
function blotch(cx: number, cy: number, s: number, rot = 0) {
  ellipse(cx, cy, 30 * s, 17 * s, C.flour, rot);
  ellipse(cx - 20 * s, cy + 5 * s, 17 * s, 11 * s, C.flour, rot);
  ellipse(cx + 21 * s, cy - 4 * s, 15 * s, 10 * s, C.flour, rot);
  ellipse(cx + 4 * s, cy - 11 * s, 14 * s, 9 * s, C.flour, rot);
}

// four-point sparkle
function sparkle(cx: number, cy: number, s: number, c: RGB) {
  poly([[cx, cy - s], [cx + s * 0.22, cy - s * 0.22], [cx + s, cy],
        [cx + s * 0.22, cy + s * 0.22], [cx, cy + s],
        [cx - s * 0.22, cy + s * 0.22], [cx - s, cy],
        [cx - s * 0.22, cy - s * 0.22]], c);
}

// wavy vertical steam curl rising from (cx, cy)
function steamCurl(cx: number, cy: number, h: number, phase: number) {
  const steps = 40;
  let px0 = cx, py0 = cy;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const x = cx + Math.sin(phase + t * Math.PI * 2.2) * 15 * (0.4 + t);
    const y = cy - h * t;
    capsule(px0, py0, x, y, 6.5 - 2.5 * t, C.steam);
    px0 = x; py0 = y;
  }
}

// ---- scene (1024x1024 coordinates) ----
// warm kitchen wall with a soft gradient and faint tile lines
for (let y = 0; y < 852; y += 12) {
  const t = y / 852;
  const c: RGB = [
    Math.round(C.wallTop[0] + (C.wallBot[0] - C.wallTop[0]) * t),
    Math.round(C.wallTop[1] + (C.wallBot[1] - C.wallTop[1]) * t),
    Math.round(C.wallTop[2] + (C.wallBot[2] - C.wallTop[2]) * t),
  ];
  rect(0, y, 1024, y + 12, c);
}
for (let i = 1; i < 6; i++) rect(0, i * 142, 1024, i * 142 + 4, C.tile);
// pale arch spotlight behind the star of the show
ellipse(512, 400, 356, 356, C.arch);
rect(156, 400, 868, 852, C.arch);
ellipse(512, 380, 292, 292, C.halo);
rect(220, 380, 804, 852, C.halo);

// wooden counter the tiny robot stands on
rect(0, 852, 1024, 1024, C.counter);
rect(0, 838, 1024, 866, C.counterTop);
rect(0, 866, 1024, 874, C.counterDark);
for (const gx of [128, 384, 640, 896]) rect(gx, 874, gx + 5, 1024, C.counterDark);
ellipse(512, 884, 300, 26, C.counterDark); // soft contact shadow

// tipped flour sack, left of the robot, spilling its contents
poly([[128, 852], [140, 736], [196, 712], [252, 736], [264, 852]], C.sackDark);
poly([[138, 852], [149, 744], [196, 722], [243, 744], [254, 852]], C.sack);
rrect(146, 700, 246, 742, 14, C.sackDark); // folded sack mouth
ellipse(196, 714, 44, 13, C.flour); // flour heaped in the mouth
// wheat stalk printed on the sack
capsule(196, 838, 196, 772, 4, C.sackDark);
for (let i = 0; i < 3; i++) {
  ellipse(182, 820 - i * 18, 13, 7, C.sackDark, -0.7);
  ellipse(210, 820 - i * 18, 13, 7, C.sackDark, 0.7);
}
puff(292, 848, 0.95); // spill beside the sack
puff(352, 862, 0.6);

// rolling pin abandoned on the right, still dusted
capsule(742, 862, 912, 838, 13, C.boardDark);
capsule(742, 862, 912, 838, 9, C.board);
capsule(700, 868, 746, 862, 7, C.counterDark);
capsule(908, 839, 950, 833, 7, C.counterDark);
blotch(820, 842, 0.7, -0.15);
puff(700, 866, 0.55);

// ---- the robot: arms raised, presenting the loaf overhead ----
// arms first (behind head and board): dark outline pass, then teal
for (const s of [-1, 1]) {
  const shX = 512 + s * 104, elX = 512 + s * 196, haX = 512 + s * 168;
  capsule(shX, 648, elX, 492, 30, C.tealDark);
  capsule(elX, 492, haX, 338, 27, C.tealDark);
  capsule(shX, 648, elX, 492, 23, C.teal);
  capsule(elX, 492, haX, 338, 20, C.teal);
  ellipse(elX, 492, 27, 27, C.tealDark); // elbow joint
  ellipse(elX, 492, 20, 20, C.tealLight);
  ellipse(elX, 492, 8, 8, C.coral);
}

// stubby legs and coral shoes planted on the counter
capsule(468, 796, 462, 852, 19, C.tealDark);
capsule(556, 796, 562, 852, 19, C.tealDark);
capsule(468, 796, 462, 852, 13, C.teal);
capsule(556, 796, 562, 852, 13, C.teal);
ellipse(458, 866, 47, 20, C.ink);
ellipse(566, 866, 47, 20, C.ink);
ellipse(458, 860, 43, 18, C.coral);
ellipse(566, 860, 43, 18, C.coral);
ellipse(442, 852, 16, 7, C.pink); // shoe shine
ellipse(550, 852, 16, 7, C.pink);
blotch(478, 856, 0.4, -0.2); // flour on the shoes, of course
blotch(588, 858, 0.38, 0.25);

// pear-shaped teal body, ending above the counter so the legs show
poly([[424, 612], [600, 612], [636, 748], [618, 816], [406, 816],
      [388, 748]], C.tealDark);
poly([[434, 620], [590, 620], [624, 746], [608, 806], [416, 806],
      [400, 746]], C.teal);
ellipse(512, 694, 96, 98, C.tealLight); // belly sheen
// cream apron with straps, pocket and a floury handprint
poly([[452, 640], [572, 640], [590, 806], [434, 806]], C.apronShade);
poly([[458, 646], [566, 646], [582, 798], [442, 798]], C.apron);
capsule(462, 646, 448, 606, 8, C.apronShade); // straps
capsule(562, 646, 576, 606, 8, C.apronShade);
ellipse(512, 668, 13, 13, C.coral); // heart-light pinned to the apron top
ellipse(508, 663, 4, 4, C.white);
rrect(482, 736, 546, 788, 10, C.apronShade); // pocket
rrect(488, 742, 540, 782, 8, C.apron);
// flour handprint slapped on the apron
ellipse(482, 716, 16, 19, C.flourShade);
for (const [fx, fy] of [[463, 693], [476, 685], [490, 685], [501, 693]] as const)
  capsule(fx, fy + 13, fx, fy, 5, C.flourShade);
blotch(558, 706, 0.65, 0.3);
blotch(458, 782, 0.55, -0.25);

// head: rounded teal shell, cream face screen, side ear-knobs
ellipse(368, 512, 30, 44, C.tealDark);
ellipse(656, 512, 30, 44, C.tealDark);
ellipse(368, 512, 20, 34, C.coral);
ellipse(656, 512, 20, 34, C.coral);
rrect(376, 404, 648, 612, 96, C.tealDark);
rrect(386, 414, 638, 602, 88, C.teal);
ellipse(470, 452, 110, 34, C.tealLight); // shell sheen
rrect(414, 446, 610, 584, 64, C.face);
// proud face: eyes rolled up at the loaf, big open grin
ellipse(472, 508, 27, 34, C.white);
ellipse(552, 508, 27, 34, C.white);
ellipse(472, 496, 15, 19, C.ink);
ellipse(552, 496, 15, 19, C.ink);
ellipse(466, 488, 5, 6, C.white);
ellipse(546, 488, 5, 6, C.white);
arc(472, 464, 30, 15, Math.PI * 1.15, Math.PI * 1.85, 6, C.ink); // brows up
arc(552, 464, 30, 15, Math.PI * 1.15, Math.PI * 1.85, 6, C.ink);
// wide proud grin: one bold smile arc, tongue peeking out below it
ellipse(512, 562, 20, 13, C.coral); // tongue
capsule(512, 552, 512, 568, 3, C.pink);
arc(512, 528, 40, 34, Math.PI * 0.12, Math.PI * 0.88, 8, C.ink);
ellipse(440, 544, 22, 13, C.pink); // rosy LED cheeks
ellipse(584, 544, 22, 13, C.pink);
// flour dusted across the face and shell
blotch(618, 452, 0.85, 0.4);
blotch(424, 576, 0.6, -0.3);
ellipse(596, 540, 12, 8, C.flour);
ellipse(452, 470, 9, 6, C.flour);

// squished chef hat, tilted, sliding off one side
rrect(404, 392, 520, 434, 16, C.apronShade);
rrect(410, 396, 514, 428, 14, C.apron);
puff(430, 380, 1.05);
puff(486, 372, 0.95);
puff(458, 352, 0.85);
blotch(486, 366, 0.5, 0.2);

// ---- the board and the gloriously lopsided loaf ----
rrect(252, 306, 772, 340, 16, C.boardDark);
rrect(258, 310, 766, 334, 14, C.board);
ellipse(512, 322, 210, 7, C.boardDark); // board grain
// mitten hands gripping under the board
for (const s of [-1, 1]) {
  ellipse(512 + s * 168, 338, 30, 24, C.tealDark);
  ellipse(512 + s * 168, 336, 24, 19, C.face);
  blotch(512 + s * 168, 330, 0.45, s * 0.3);
}

// loaf silhouette: tall dome on the left, slumping to the right,
// with one sad flap drooping over the board's right edge.
// dark crust outline pass (slightly larger shapes)
ellipse(404, 232, 154, 104, C.crustDark, -0.07);
ellipse(548, 262, 134, 72, C.crustDark, 0.1);
ellipse(668, 294, 90, 44, C.crustDark, 0.22);
ellipse(728, 352, 52, 76, C.crustDark, 0.12);
// golden crust
ellipse(404, 234, 146, 97, C.crust, -0.07);
ellipse(548, 264, 126, 65, C.crust, 0.1);
ellipse(668, 296, 83, 38, C.crust, 0.22);
ellipse(728, 352, 45, 69, C.crust, 0.12);
// toasted sheen on the proud dome, pale slump on the sad side
ellipse(372, 188, 96, 46, C.crustLight, -0.18);
ellipse(650, 288, 58, 23, C.crumb, 0.22);
ellipse(728, 330, 26, 40, C.crustLight, 0.12);
// one brave bubble bump on top
ellipse(448, 142, 34, 30, C.crustDark);
ellipse(448, 144, 28, 24, C.crustLight);
ellipse(438, 134, 10, 7, C.crumb);
// sourdough score slashes across the dome, sunk into the crust
capsule(326, 218, 380, 194, 7, C.crumb);
capsule(394, 192, 450, 170, 7, C.crumb);
capsule(462, 180, 510, 168, 6, C.crumb);
capsule(552, 234, 596, 223, 6, C.crumb);
// wobble arcs: the drooping flap is still deciding whether to fall
arc(796, 368, 30, 44, -0.7, 0.7, 5, C.crustDark);
arc(820, 368, 44, 62, -0.6, 0.6, 5, C.crustDark);
// flour dusting settled on the crust
blotch(356, 176, 0.9, -0.25);
blotch(520, 206, 0.7, 0.15);
blotch(640, 262, 0.55, 0.3);
ellipse(728, 402, 13, 18, C.crust); // drip tip of the droop
ellipse(724, 396, 5, 7, C.crustLight);

// steam curls rising off the fresh loaf
steamCurl(368, 152, 84, 0.4);
steamCurl(492, 166, 96, 2.4);
steamCurl(624, 234, 72, 1.2);

// pride sparkles around the trophy loaf
sparkle(212, 196, 26, C.gold);
sparkle(818, 176, 30, C.gold);
sparkle(852, 300, 20, C.gold);
sparkle(176, 330, 18, C.gold);
sparkle(512, 66, 20, C.gold);

// flour everywhere else: puffs at the feet, dust in the air
puff(392, 872, 0.8);
puff(636, 874, 0.85);
puff(512, 888, 0.6);
for (const [dx, dy, dr] of [[300, 470, 7], [724, 452, 8], [268, 612, 6],
                            [758, 600, 7], [340, 700, 5], [692, 712, 6],
                            [512, 392, 5], [228, 760, 6], [800, 742, 5]] as const)
  ellipse(dx, dy, dr, dr, C.flour);

// ---- downsample + PNG encode ----
const raw = Buffer.alloc(1024 * (1 + 1024 * 3));
for (let y = 0; y < 1024; y++) {
  raw[y * (1 + 3072)] = 0;
  for (let x = 0; x < 1024; x++) {
    for (let ch = 0; ch < 3; ch++) {
      let s = 0;
      for (let dy = 0; dy < SS; dy++)
        for (let dx = 0; dx < SS; dx++)
          s += buf[((y * SS + dy) * W + x * SS + dx) * 3 + ch];
      raw[y * (1 + 3072) + 1 + x * 3 + ch] = Math.round(s / (SS * SS));
    }
  }
}

const crcTable = new Int32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});
function crc32(b: Buffer): number {
  let c = -1;
  for (const byte of b) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}
function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(1024, 0); ihdr.writeUInt32BE(1024, 4);
ihdr[8] = 8; ihdr[9] = 2; // 8-bit RGB
const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk("IHDR", ihdr),
  chunk("IDAT", deflateSync(raw, { level: 9 })),
  chunk("IEND", Buffer.alloc(0)),
]);

mkdirSync("/output", { recursive: true });
writeFileSync("/output/entry.png", png);
console.log(`wrote /output/entry.png ${png.length} bytes`);
