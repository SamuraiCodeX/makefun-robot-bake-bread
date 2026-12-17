// "He Baked It Himself" — a tiny kitchen robot presents its first
// sourdough like a championship trophy. The loaf is enormous, golden,
// and sliding decisively toward one end of the tray; the robot, dusted
// head to toe in flour, could not be prouder. One joke, read at a
// glance: small earnest baker, catastrophically lopsided bread.
//
// The picture is drawn by a small deterministic rasteriser using only
// the Node standard library: shapes are painted into a 2x supersampled
// RGB buffer, box-downsampled for smooth edges, and encoded as PNG by
// hand (CRC32 + node:zlib). No image assets, no unseeded randomness —
// every run produces the identical 1024x1024 frame.

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { deflateSync } from "node:zlib";

// ------------------------------------------------------------- canvas
const SIZE = 1024;
const SS = 2;
const CW = SIZE * SS;
const buf = new Uint8ClampedArray(CW * CW * 3);

type RGB = [number, number, number];
const rgb = (hexValue: string): RGB => [
  parseInt(hexValue.slice(1, 3), 16),
  parseInt(hexValue.slice(3, 5), 16),
  parseInt(hexValue.slice(5, 7), 16),
];

const INK = rgb("#3a2a24");
const WALL_HI = rgb("#fdeeda");
const WALL_LO = rgb("#f7d9b0");
const TILE = rgb("#f3c892");
const FLOOR = rgb("#c98a5a");
const FLOOR_LINE = rgb("#a96f42");
const WOOD = rgb("#9a6238");
const WOOD_DARK = rgb("#7a4a28");
const TEAL = rgb("#2e8f86");
const TEAL_DARK = rgb("#1f6a63");
const TEAL_LIGHT = rgb("#57b8ac");
const CREAM = rgb("#fff6e8");
const METAL = rgb("#cfd8dc");
const METAL_DARK = rgb("#8fa3ab");
const CORAL = rgb("#f08080");
const CORAL_DARK = rgb("#d95f5f");
const CRUST = rgb("#d98a3d");
const CRUST_DARK = rgb("#b06424");
const CRUST_LIGHT = rgb("#f0b269");
const SCORE = rgb("#ffe3b3");
const FLOUR = rgb("#ffffff");
const FLOUR_SHADE = rgb("#e8ddcb");
const EYE = rgb("#263238");
const CHEEK = rgb("#f6a6a0");

function put(x: number, y: number, c: RGB, alpha: number): void {
  if (x < 0 || y < 0 || x >= CW || y >= CW) return;
  const i = (y * CW + x) * 3;
  buf[i] = buf[i] * (1 - alpha) + c[0] * alpha;
  buf[i + 1] = buf[i + 1] * (1 - alpha) + c[1] * alpha;
  buf[i + 2] = buf[i + 2] * (1 - alpha) + c[2] * alpha;
}

// Fill every supersampled pixel inside the bounding box whose logical
// coordinates satisfy the predicate.
function fill(
  x0: number, y0: number, x1: number, y1: number,
  c: RGB, alpha: number,
  test: (x: number, y: number) => boolean,
): void {
  const sx0 = Math.max(0, Math.floor(x0 * SS));
  const sy0 = Math.max(0, Math.floor(y0 * SS));
  const sx1 = Math.min(CW - 1, Math.ceil(x1 * SS));
  const sy1 = Math.min(CW - 1, Math.ceil(y1 * SS));
  for (let y = sy0; y <= sy1; y++) {
    for (let x = sx0; x <= sx1; x++) {
      if (test((x + 0.5) / SS, (y + 0.5) / SS)) put(x, y, c, alpha);
    }
  }
}

function ellipse(
  cx: number, cy: number, rx: number, ry: number,
  c: RGB, alpha = 1, rot = 0,
): void {
  const cos = Math.cos(rot);
  const sin = Math.sin(rot);
  const ext = Math.max(rx, ry) + 2;
  fill(cx - ext, cy - ext, cx + ext, cy + ext, c, alpha, (x, y) => {
    const dx = x - cx;
    const dy = y - cy;
    const u = (dx * cos + dy * sin) / rx;
    const v = (-dx * sin + dy * cos) / ry;
    return u * u + v * v <= 1;
  });
}

// Ellipse with a bold storybook outline: ink silhouette, fill inside.
function outlinedEllipse(
  cx: number, cy: number, rx: number, ry: number,
  c: RGB, lw = 5, rot = 0,
): void {
  ellipse(cx, cy, rx + lw, ry + lw, INK, 1, rot);
  ellipse(cx, cy, rx, ry, c, 1, rot);
}

function rrect(
  x: number, y: number, w: number, h: number, r: number,
  c: RGB, alpha = 1,
): void {
  fill(x, y, x + w, y + h, c, alpha, (px, py) => {
    const qx = Math.max(x + r - px, px - (x + w - r), 0);
    const qy = Math.max(y + r - py, py - (y + h - r), 0);
    return qx * qx + qy * qy <= r * r;
  });
}

function outlinedRRect(
  x: number, y: number, w: number, h: number, r: number,
  c: RGB, lw = 5,
): void {
  rrect(x - lw, y - lw, w + 2 * lw, h + 2 * lw, r + lw, INK);
  rrect(x, y, w, h, r, c);
}

type Pt = [number, number];

function polygon(pts: Pt[], c: RGB, alpha = 1): void {
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  fill(
    Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys),
    c, alpha,
    (x, y) => {
      let inside = false;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const [xi, yi] = pts[i];
        const [xj, yj] = pts[j];
        if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) {
          inside = !inside;
        }
      }
      return inside;
    },
  );
}

// A thick round-ended stroke between two points (arms, legs, slashes).
function capsule(
  x1: number, y1: number, x2: number, y2: number,
  width: number, c: RGB, alpha = 1,
): void {
  const r = width / 2;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy || 1;
  fill(
    Math.min(x1, x2) - r - 1, Math.min(y1, y2) - r - 1,
    Math.max(x1, x2) + r + 1, Math.max(y1, y2) + r + 1,
    c, alpha,
    (x, y) => {
      const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / len2));
      const ex = x1 + t * dx - x;
      const ey = y1 + t * dy - y;
      return ex * ex + ey * ey <= r * r;
    },
  );
}

// A curved stroke along an elliptical arc (smiles, score marks).
function arcStroke(
  cx: number, cy: number, rx: number, ry: number,
  from: number, to: number, width: number, c: RGB, alpha = 1,
): void {
  const steps = 44;
  let prev: Pt = [cx + rx * Math.cos(from), cy + ry * Math.sin(from)];
  for (let i = 1; i <= steps; i++) {
    const t = from + ((to - from) * i) / steps;
    const next: Pt = [cx + rx * Math.cos(t), cy + ry * Math.sin(t)];
    capsule(prev[0], prev[1], next[0], next[1], width, c, alpha);
    prev = next;
  }
}

// Seeded PRNG: flour lands in exactly the same spots on every run.
function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = seededRandom(20261217);

// One soft puff of flour: overlapping white lobes over a shaded base.
function flourPuff(cx: number, cy: number, r: number): void {
  ellipse(cx, cy + r * 0.18, r, r * 0.62, FLOUR_SHADE, 0.9);
  for (let i = 0; i < 5; i++) {
    const ang = (i / 5) * Math.PI * 2 + rand() * 0.6;
    ellipse(
      cx + Math.cos(ang) * r * 0.5,
      cy + Math.sin(ang) * r * 0.3,
      r * 0.55, r * 0.42, FLOUR,
    );
  }
  ellipse(cx, cy - r * 0.08, r * 0.78, r * 0.55, FLOUR);
}

// Rotate a local point around a centre (for the tilted tray and loaf).
function rotated(cx: number, cy: number, dx: number, dy: number, rot: number): Pt {
  return [
    cx + dx * Math.cos(rot) - dy * Math.sin(rot),
    cy + dx * Math.sin(rot) + dy * Math.cos(rot),
  ];
}

// ------------------------------------------------------------- kitchen
// Warm wall gradient, a tiled backsplash band, wooden floor.
for (let y = 0; y < CW; y++) {
  const ly = y / SS;
  const t = Math.min(1, ly / 800);
  const c: RGB = ly < 800
    ? [
        WALL_HI[0] + (WALL_LO[0] - WALL_HI[0]) * t,
        WALL_HI[1] + (WALL_LO[1] - WALL_HI[1]) * t,
        WALL_HI[2] + (WALL_LO[2] - WALL_HI[2]) * t,
      ]
    : FLOOR;
  for (let x = 0; x < CW; x++) put(x, y, c, 1);
}
rrect(0, 596, SIZE, 204, 0, TILE, 0.55);
for (let i = 0; i <= 8; i++) capsule(i * 128, 596, i * 128, 800, 3, WALL_LO, 0.8);
capsule(0, 664, SIZE, 664, 3, WALL_LO, 0.8);
capsule(0, 732, SIZE, 732, 3, WALL_LO, 0.8);
rrect(0, 796, SIZE, 14, 0, WOOD_DARK);
for (let i = 0; i < 6; i++) capsule(0, 838 + i * 34, SIZE, 838 + i * 34, 3, FLOOR_LINE, 0.55);
for (let i = 0; i < 5; i++) capsule(120 + i * 210, 810, 60 + i * 210, SIZE, 3, FLOOR_LINE, 0.35);

// Window with morning light, top-left; shelf with jars, top-right.
// Both stay small and quiet so the robot and loaf own the frame.
outlinedRRect(64, 84, 196, 236, 18, rgb("#bfe6ef"), 7);
capsule(162, 84, 162, 320, 8, WOOD_DARK);
capsule(64, 202, 260, 202, 8, WOOD_DARK);
ellipse(112, 140, 30, 30, rgb("#ffd66e"));
ellipse(208, 262, 44, 20, FLOUR, 0.9);
ellipse(116, 282, 52, 18, FLOUR, 0.75);
outlinedRRect(48, 320, 228, 20, 8, WOOD, 5);
outlinedEllipse(104, 300, 20, 22, CORAL, 4);
capsule(104, 282, 104, 258, 6, TEAL_DARK);
ellipse(88, 258, 16, 10, TEAL, 1, -0.5);
ellipse(120, 258, 16, 10, TEAL_LIGHT, 1, 0.5);

capsule(756, 236, 968, 236, 14, WOOD_DARK);
for (const [jx, jw, jh, jc] of [
  [786, 52, 84, rgb("#f2c14e")],
  [856, 44, 66, CORAL],
  [916, 48, 96, TEAL_LIGHT],
] as Array<[number, number, number, RGB]>) {
  outlinedRRect(jx - jw / 2, 236 - jh, jw, jh, 12, jc, 5);
  rrect(jx - jw / 2 + 6, 236 - jh + 14, jw - 12, 22, 6, CREAM, 0.85);
  rrect(jx - 16, 236 - jh - 14, 32, 16, 6, WOOD_DARK);
}
// A hanging pan and a whisk, far right, out of the loaf's way.
capsule(936, 300, 936, 348, 8, METAL_DARK);
outlinedEllipse(936, 398, 52, 52, METAL, 6);
ellipse(936, 398, 36, 36, METAL_DARK, 0.55);

// Counter the robot stands in front of, with an oven glow at the right.
outlinedRRect(88, 700, 848, 112, 16, WOOD, 6);
rrect(88, 700, 848, 26, 12, rgb("#b57a48"));
outlinedRRect(700, 738, 196, 62, 12, rgb("#4a3428"), 5);
ellipse(798, 769, 74, 20, rgb("#ff9d45"), 0.85);
ellipse(798, 769, 44, 12, rgb("#ffc46b"), 0.9);
// Mixing bowl and rolling pin abandoned on the counter, left side.
polygon([[128, 700], [252, 700], [228, 748], [152, 748]], CORAL);
arcStroke(190, 700, 62, 16, 0, Math.PI, 7, CORAL_DARK);
ellipse(190, 694, 56, 13, FLOUR);
capsule(282, 688, 386, 672, 26, rgb("#e8c39a"));
capsule(268, 690, 292, 687, 12, WOOD_DARK);
capsule(380, 673, 404, 670, 12, WOOD_DARK);

// --------------------------------------------------------------- robot
// Ground shadow first, then stubby legs and coral shoes.
ellipse(512, 952, 300, 44, rgb("#000000"), 0.16);
capsule(448, 856, 440, 916, 44, TEAL_DARK);
capsule(576, 856, 584, 916, 44, TEAL_DARK);
outlinedEllipse(428, 932, 58, 28, CORAL, 6, -0.06);
outlinedEllipse(596, 932, 58, 28, CORAL, 6, 0.06);
capsule(392, 918, 464, 918, 8, CREAM);
capsule(560, 918, 632, 918, 8, CREAM);

// Round teal body with a cream apron, pocket, and flour handprints.
outlinedEllipse(512, 752, 168, 158, TEAL, 7);
ellipse(512, 700, 130, 96, TEAL_LIGHT, 0.55);
polygon(
  [[428, 664], [596, 664], [626, 872], [398, 872]],
  CREAM,
);
arcStroke(512, 668, 86, 30, Math.PI * 0.08, Math.PI * 0.92, 6, FLOUR_SHADE);
capsule(428, 664, 398, 872, 6, FLOUR_SHADE);
capsule(596, 664, 626, 872, 6, FLOUR_SHADE);
outlinedRRect(472, 792, 80, 58, 12, rgb("#f7ead2"), 4);
capsule(472, 812, 552, 812, 5, FLOUR_SHADE);
// Apron straps and a coral bow at the neck.
capsule(452, 668, 478, 612, 14, CREAM);
capsule(572, 668, 546, 612, 14, CREAM);
polygon([[512, 632], [468, 612], [472, 652]], CORAL);
polygon([[512, 632], [556, 612], [552, 652]], CORAL);
outlinedEllipse(512, 632, 15, 15, CORAL_DARK, 4);
// Flour smears and a proud white handprint on the apron.
ellipse(452, 736, 34, 20, FLOUR, 0.85, 0.5);
ellipse(580, 706, 26, 15, FLOUR, 0.8, -0.4);
ellipse(512, 760, 20, 24, FLOUR, 0.9);
for (let i = 0; i < 4; i++) {
  ellipse(492 + i * 13, 728 - Math.abs(i - 1.5) * 4, 6, 12, FLOUR, 0.9);
}
// Chest dial on the apron bib: a little heart gauge, pinned at pride.
outlinedEllipse(512, 706, 27, 27, rgb("#e8f4f1"), 5);
polygon(
  [[512, 722], [494, 704], [500, 692], [512, 700], [524, 692], [530, 704]],
  CORAL_DARK,
);
ellipse(512, 706, 5, 5, INK);

// Arms raised high, holding the tray up like a trophy. Segmented
// metal arms with teal shoulder balls and coral oven-mitt hands.
for (const side of [-1, 1] as const) {
  const shoulder: Pt = [512 + side * 150, 700];
  const elbow: Pt = [512 + side * 234, side < 0 ? 536 : 578];
  // Wrists land exactly under the two ends of the tilted tray, so the
  // high arm reaches far up and the low arm braces against the slide.
  const wrist: Pt = side < 0 ? [214, 304] : [810, 492];
  capsule(shoulder[0], shoulder[1], elbow[0], elbow[1], 46, METAL_DARK);
  capsule(shoulder[0], shoulder[1], elbow[0], elbow[1], 34, METAL);
  capsule(elbow[0], elbow[1], wrist[0], wrist[1], 42, METAL_DARK);
  capsule(elbow[0], elbow[1], wrist[0], wrist[1], 30, METAL);
  // Segment rings along the forearms, so they read as robot arms.
  for (const t of [0.35, 0.65]) {
    const rx = elbow[0] + (wrist[0] - elbow[0]) * t;
    const ry = elbow[1] + (wrist[1] - elbow[1]) * t;
    outlinedEllipse(rx, ry, 21, 21, METAL, 4);
  }
  outlinedEllipse(elbow[0], elbow[1], 27, 27, TEAL, 5);
  outlinedEllipse(shoulder[0], shoulder[1], 40, 40, TEAL_DARK, 6);
  ellipse(shoulder[0] - 12, shoulder[1] - 14, 13, 10, TEAL_LIGHT, 0.9);
}

// Head: big cream dome, ear dials, antenna with a coral bulb.
outlinedEllipse(512, 540, 146, 128, CREAM, 7);
ellipse(512, 486, 112, 66, FLOUR, 0.65);
for (const side of [-1, 1] as const) {
  outlinedEllipse(512 + side * 148, 548, 26, 36, TEAL, 6);
  ellipse(512 + side * 148, 548, 11, 17, TEAL_LIGHT);
}
// (No antenna: the chef hat and ear dials carry the silhouette, and
// anything taller would collide with the tray.)

// Chef hat, knocked sideways by the tray, flour-dusted and drooping.
{
  const hatRot = -0.42;
  const bandC = rotated(452, 448, 0, 0, hatRot);
  const band: Pt[] = [
    rotated(bandC[0], bandC[1], -86, -20, hatRot),
    rotated(bandC[0], bandC[1], 86, -20, hatRot),
    rotated(bandC[0], bandC[1], 86, 26, hatRot),
    rotated(bandC[0], bandC[1], -86, 26, hatRot),
  ];
  polygon(band, INK);
  const bandIn: Pt[] = [
    rotated(bandC[0], bandC[1], -79, -14, hatRot),
    rotated(bandC[0], bandC[1], 79, -14, hatRot),
    rotated(bandC[0], bandC[1], 79, 20, hatRot),
    rotated(bandC[0], bandC[1], -79, 20, hatRot),
  ];
  polygon(bandIn, FLOUR);
  for (const [dx, dy, r] of [
    [-58, -52, 46], [0, -72, 56], [58, -50, 44], [-24, -40, 48], [30, -38, 46],
  ] as Array<[number, number, number]>) {
    const [hx, hy] = rotated(bandC[0], bandC[1], dx, dy, hatRot);
    outlinedEllipse(hx, hy, r, r * 0.82, FLOUR, 5, hatRot);
  }
  const [fx, fy] = rotated(bandC[0], bandC[1], -30, -66, hatRot);
  ellipse(fx, fy, 26, 14, FLOUR_SHADE, 0.7, hatRot);
}

// Face: huge sparkling eyes gazing up at the loaf, rosy cheeks, and
// a small open smile of pure, unearned confidence.
for (const side of [-1, 1] as const) {
  const ex = 512 + side * 58;
  outlinedEllipse(ex, 536, 30, 40, FLOUR, 5);
  ellipse(ex, 514, 19, 27, EYE);
  ellipse(ex - 7, 502, 7, 10, FLOUR);
  ellipse(ex + 8, 526, 4, 6, FLOUR, 0.9);
  // Raised happy brows.
  arcStroke(ex, 486, 30, 16, Math.PI * 1.12, Math.PI * 1.88, 8, INK);
  // Rosy cheek with a flour fingerprint in it.
  ellipse(512 + side * 104, 592, 30, 19, CHEEK, 0.85, side * -0.15);
}
ellipse(512, 572, 9, 7, CORAL_DARK, 0.8);
ellipse(512, 606, 30, 24, INK);
ellipse(512, 600, 30, 20, rgb("#7a3b34"));
ellipse(512, 614, 18, 11, CORAL);
arcStroke(512, 590, 34, 24, Math.PI * 0.12, Math.PI * 0.88, 6, INK);
// Flour dust across the forehead and one cheek.
ellipse(468, 470, 30, 13, FLOUR, 0.9, -0.3);
ellipse(560, 462, 20, 10, FLOUR, 0.85, 0.4);
ellipse(408, 580, 16, 10, FLOUR, 0.9, 0.5);

// --------------------------------------------------- the loaf (star)
// Tray tilted hard; the sourdough has slid and swollen toward the
// low end, one fat cheek drooping over the edge, the far end small
// and apologetic. This is the punchline, so it is BIG.
const TRAY_C: Pt = [512, 372];
const TILT = 0.30; // right side down: the loaf is escaping rightward
{
  // Tray: long metal platter with a raised rim, drawn as a rotated slab.
  const trayPts: Pt[] = [
    rotated(TRAY_C[0], TRAY_C[1], -330, -18, TILT),
    rotated(TRAY_C[0], TRAY_C[1], 330, -18, TILT),
    rotated(TRAY_C[0], TRAY_C[1], 312, 20, TILT),
    rotated(TRAY_C[0], TRAY_C[1], -312, 20, TILT),
  ];
  polygon(trayPts, INK);
  const trayIn: Pt[] = [
    rotated(TRAY_C[0], TRAY_C[1], -322, -11, TILT),
    rotated(TRAY_C[0], TRAY_C[1], 322, -11, TILT),
    rotated(TRAY_C[0], TRAY_C[1], 306, 13, TILT),
    rotated(TRAY_C[0], TRAY_C[1], -306, 13, TILT),
  ];
  polygon(trayIn, METAL);
  const [rimX1, rimY1] = rotated(TRAY_C[0], TRAY_C[1], -322, -11, TILT);
  const [rimX2, rimY2] = rotated(TRAY_C[0], TRAY_C[1], 322, -11, TILT);
  capsule(rimX1, rimY1, rimX2, rimY2, 7, FLOUR, 0.8);
  // Flour scattered on the tray where the loaf used to be.
  for (const dx of [-290, -230, -170]) {
    const [fx, fy] = rotated(TRAY_C[0], TRAY_C[1], dx, -6, TILT);
    ellipse(fx, fy, 34, 9, FLOUR, 0.9, TILT);
  }
}
{
  // Loaf body: a round sourdough boule, not a baguette — tall, domed,
  // and rotated a touch further than the tray because it is mid-slide.
  const LOAF_C: Pt = [558, 252];
  const LOAF_ROT = 0.36;
  // Main mass plus the swollen low-end cheek and the small high end.
  outlinedEllipse(LOAF_C[0], LOAF_C[1], 268, 172, CRUST, 7, LOAF_ROT);
  const [cheekX, cheekY] = rotated(LOAF_C[0], LOAF_C[1], 196, 58, LOAF_ROT);
  ellipse(cheekX, cheekY, 122, 112, CRUST, 1, LOAF_ROT);
  arcStroke(cheekX, cheekY, 122, 112, -0.4, 1.9, 7, INK);
  const [tipX, tipY] = rotated(LOAF_C[0], LOAF_C[1], -222, -26, LOAF_ROT);
  ellipse(tipX, tipY, 62, 58, CRUST, 1, LOAF_ROT);
  // Golden top light and a darker baked underside.
  const [topX, topY] = rotated(LOAF_C[0], LOAF_C[1], -36, -84, LOAF_ROT);
  ellipse(topX, topY, 196, 82, CRUST_LIGHT, 0.7, LOAF_ROT);
  const [underX, underY] = rotated(LOAF_C[0], LOAF_C[1], 52, 112, LOAF_ROT);
  ellipse(underX, underY, 210, 62, CRUST_DARK, 0.6, LOAF_ROT);
  // One big curved score across the dome, cream where the crust split,
  // drawn as short segments in loaf-local space so it hugs the tilt.
  const scorePts: Pt[] = [];
  for (let i = 0; i <= 16; i++) {
    const t = i / 16;
    const dx = -190 + t * 360;
    const dy = -96 + Math.sin(t * Math.PI) * -34 + t * 46;
    scorePts.push(rotated(LOAF_C[0], LOAF_C[1], dx, dy, LOAF_ROT));
  }
  for (let i = 1; i < scorePts.length; i++) {
    capsule(
      scorePts[i - 1][0], scorePts[i - 1][1] + 14,
      scorePts[i][0], scorePts[i][1] + 14, 34, CRUST_DARK, 0.55,
    );
  }
  for (let i = 1; i < scorePts.length; i++) {
    capsule(
      scorePts[i - 1][0], scorePts[i - 1][1],
      scorePts[i][0], scorePts[i][1], 30, SCORE,
    );
  }
  for (let i = 1; i < scorePts.length; i++) {
    capsule(
      scorePts[i - 1][0], scorePts[i - 1][1] - 4,
      scorePts[i][0], scorePts[i][1] - 4, 12, rgb("#fff3d6"),
    );
  }
  // A whisper of flour dusting on the crust, kept faint and broken
  // into small patches so it never reads as decoration, plus
  // baked-on speckles below.
  for (const [dx, dy, r] of [
    [-150, 44, 26], [-104, 26, 20], [-8, 30, 28], [38, 12, 20],
    [132, 72, 24], [178, 52, 18],
  ] as Array<[number, number, number]>) {
    const [fx, fy] = rotated(LOAF_C[0], LOAF_C[1], dx, dy, LOAF_ROT);
    ellipse(fx, fy, r, r * 0.36, FLOUR, 0.22, LOAF_ROT);
  }
  for (let i = 0; i < 26; i++) {
    const dx = -240 + rand() * 480;
    const dy = -120 + rand() * 230;
    if ((dx / 262) ** 2 + (dy / 166) ** 2 > 0.92) continue;
    const [sx, sy] = rotated(LOAF_C[0], LOAF_C[1], dx, dy, LOAF_ROT);
    ellipse(sx, sy, 5 + rand() * 6, 4 + rand() * 4, CRUST_DARK, 0.45, LOAF_ROT);
  }
  // The drooping cheek gets a worried little drip of dough.
  const [dripX, dripY] = rotated(LOAF_C[0], LOAF_C[1], 272, 118, LOAF_ROT);
  ellipse(dripX, dripY + 16, 26, 40, CRUST, 1, 0.2);
  arcStroke(dripX, dripY + 16, 26, 40, -0.6, 2.4, 6, INK);
  ellipse(dripX - 8, dripY + 2, 10, 16, CRUST_LIGHT, 0.8, 0.2);
}
// Oven mitts last, drawn over the tray ends so the grip is unmistakable:
// thumbs hooked over the rim, fingers curled underneath, flour on both.
for (const [mx, my, side] of [
  [206, 282, -1], [818, 470, 1],
] as Array<[number, number, number]>) {
  outlinedEllipse(mx, my + 14, 42, 36, CORAL, 6, side * TILT);
  ellipse(mx - side * 34, my - 16, 16, 24, CORAL, 1, side * 0.7);
  arcStroke(mx - side * 34, my - 16, 16, 24, Math.PI * 0.9, Math.PI * 1.9, 5, INK);
  arcStroke(mx, my + 14, 32, 26, Math.PI * 0.12, Math.PI * 0.88, 5, CORAL_DARK);
  capsule(mx - 22, my + 34, mx - 18, my + 48, 7, CORAL_DARK);
  capsule(mx + 2, my + 38, mx + 6, my + 52, 7, CORAL_DARK);
  ellipse(mx - 12, my - 2, 17, 9, FLOUR, 0.9, -0.4);
  ellipse(mx + 16, my + 22, 12, 7, FLOUR, 0.8, 0.3);
}

// Crumbs and flour puffs falling off the escaping end.
for (const [x, y, r] of [
  [884, 470, 13], [916, 540, 10], [858, 586, 9], [928, 640, 12], [892, 712, 8],
] as Array<[number, number, number]>) {
  outlinedEllipse(x, y, r, r * 0.8, CRUST_LIGHT, 4, rand());
}
flourPuff(852, 428, 30);
flourPuff(150, 452, 26);
flourPuff(196, 380, 20);
// Tilt motion lines near the high end: it was level a second ago.
arcStroke(196, 300, 74, 54, Math.PI * 1.05, Math.PI * 1.5, 7, INK, 0.45);
arcStroke(168, 330, 96, 72, Math.PI * 1.08, Math.PI * 1.45, 7, INK, 0.3);
// Sparkles of pride around the loaf.
for (const [x, y, s] of [
  [300, 128, 22], [742, 96, 26], [884, 210, 20], [150, 210, 17],
] as Array<[number, number, number]>) {
  polygon(
    [[x, y - s], [x + s * 0.28, y - s * 0.28], [x + s, y],
     [x + s * 0.28, y + s * 0.28], [x, y + s], [x - s * 0.28, y + s * 0.28],
     [x - s, y], [x - s * 0.28, y - s * 0.28]],
    rgb("#ffb84d"),
  );
}

// Flour sack slumped at the robot's feet, spilled trail and footprints.
polygon([[128, 952], [150, 830], [262, 830], [284, 952]], rgb("#e5d3ae"));
polygon([[128, 952], [150, 830], [262, 830], [284, 952]], INK, 0);
capsule(150, 830, 128, 952, 7, INK);
capsule(262, 830, 284, 952, 7, INK);
capsule(128, 952, 284, 952, 7, INK);
outlinedEllipse(206, 830, 58, 20, FLOUR, 6);
ellipse(206, 824, 40, 13, FLOUR_SHADE, 0.7);
outlinedRRect(162, 872, 88, 52, 10, CREAM, 4);
// A wheat stalk on the label, so the sack reads as flour at a glance.
capsule(206, 918, 206, 880, 5, rgb("#c98a2d"));
for (let i = 0; i < 3; i++) {
  ellipse(194, 888 + i * 11, 11, 6, rgb("#e0aa4e"), 1, -0.7);
  ellipse(218, 888 + i * 11, 11, 6, rgb("#e0aa4e"), 1, 0.7);
}
ellipse(206, 878, 7, 12, rgb("#e0aa4e"));
flourPuff(318, 946, 40);
flourPuff(396, 962, 30);
ellipse(660, 968, 34, 12, FLOUR, 0.85, 0.2);
ellipse(736, 950, 28, 10, FLOUR, 0.75, -0.2);
ellipse(806, 972, 24, 9, FLOUR, 0.65, 0.15);
// Dust motes hanging in the morning light.
for (let i = 0; i < 40; i++) {
  const x = 60 + rand() * 904;
  const y = 60 + rand() * 700;
  ellipse(x, y, 3 + rand() * 4, 3 + rand() * 4, FLOUR, 0.35);
}

// ---------------------------------------------------------- PNG encode
// Box-downsample the supersampled buffer to the final 1024x1024.
const raw = Buffer.alloc(SIZE * (1 + SIZE * 3));
for (let y = 0; y < SIZE; y++) {
  const rowStart = y * (1 + SIZE * 3);
  raw[rowStart] = 0; // filter: none
  for (let x = 0; x < SIZE; x++) {
    let r = 0;
    let g = 0;
    let b = 0;
    for (let dy = 0; dy < SS; dy++) {
      for (let dx = 0; dx < SS; dx++) {
        const i = ((y * SS + dy) * CW + (x * SS + dx)) * 3;
        r += buf[i];
        g += buf[i + 1];
        b += buf[i + 2];
      }
    }
    const o = rowStart + 1 + x * 3;
    raw[o] = Math.round(r / (SS * SS));
    raw[o + 1] = Math.round(g / (SS * SS));
    raw[o + 2] = Math.round(b / (SS * SS));
  }
}

const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();

function crc32(data: Buffer): number {
  let c = 0xffffffff;
  for (const byte of data) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, "ascii");
  const tail = Buffer.alloc(4);
  tail.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0);
  return Buffer.concat([head, data, tail]);
}

const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(SIZE, 0);
ihdr.writeUInt32BE(SIZE, 4);
ihdr[8] = 8; // bit depth
ihdr[9] = 2; // colour type: truecolour RGB
ihdr[10] = 0; // compression
ihdr[11] = 0; // filter
ihdr[12] = 0; // interlace

const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  pngChunk("IHDR", ihdr),
  pngChunk("IDAT", deflateSync(raw, { level: 9 })),
  pngChunk("IEND", Buffer.alloc(0)),
]);

// Gate checks, enforced before anything is written: a whole PNG,
// exactly 1024x1024, at most 1 MiB.
if (SIZE !== 1024) throw new Error("gate wants a 1024x1024 image");
if (png.length > 1_048_576) {
  throw new Error(`PNG is ${png.length} bytes, gate is 1048576`);
}
if (png.subarray(1, 4).toString("ascii") !== "PNG") {
  throw new Error("encoder did not produce a PNG signature");
}
if (png.readUInt32BE(16) !== 1024 || png.readUInt32BE(20) !== 1024) {
  throw new Error("IHDR does not declare 1024x1024");
}

const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, "entry.png"), png);
console.log(`entry.png written to ${outDir} (${png.length} bytes, 1024x1024)`);
