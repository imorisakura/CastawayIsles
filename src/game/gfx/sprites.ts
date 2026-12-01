import { COL, Px, bayer, hash, makeNoise, ramp, rng } from "./core";
import { buildRoomSprites } from "./rooms";

/**
 * Props, boats and characters, drawn from shapes with light from the top left and a 1px ink
 * outline. Each function returns pixel buffers; buildSprites() turns them into named canvases.
 */

const LEAF = [COL.leafDeep, COL.leafDark, COL.leaf, COL.leafLight, COL.leafTip];
const ROCK = [COL.rockDeep, COL.rockDark, COL.rock, COL.rockLight, COL.rockTip];
const BARK = [COL.barkDeep, COL.bark, COL.barkLight, COL.wood];
const DRIFT = [COL.barkLight, COL.wood, COL.woodLight, COL.bleached];

/* ------------------------------------------------------------------ palms */

function palm(seed: number, sway: number) {
  const p = new Px(40, 54);
  const r = rng(seed);
  const lean = (r() - 0.5) * 8;
  const baseX = 20;
  const topY = 16;
  // Trunk: a curve from the roots to the crown, banded like real palm bark.
  const pts: [number, number][] = [];
  for (let y = 52; y >= topY; y--) {
    const t = (52 - y) / (52 - topY);
    pts.push([baseX + lean * t * t, y]);
  }
  for (const [x, y] of pts) {
    const t = (52 - y) / (52 - topY);
    const w = t < 0.12 ? 3 : 2;
    const band = (y + Math.round(x)) % 3 === 0;
    for (let dx = -w; dx <= w - (t < 0.12 ? 0 : 1); dx++) {
      const side = (dx + w) / (2 * w);
      let c = side < 0.3 ? COL.barkLight : side < 0.75 ? COL.bark : COL.barkDeep;
      if (band) c = side < 0.3 ? COL.wood : COL.barkDeep;
      p.set(x + dx, y, c);
    }
  }
  // Roots flare.
  p.set(baseX - 4, 52, COL.bark);
  p.set(baseX + 3, 52, COL.barkDeep);
  const cx = baseX + lean;
  const cy = topY;
  // Fronds: back ones first (darker), then the front. Each is a drooping arc with leaflets.
  const fronds = [-2.7, -2.1, -1.0, -0.45, 3.6, 0.15, 0.75, 2.55, 3.05, 1.55];
  const frond = (a: number, len: number, droop: number, dark: boolean, k: number) => {
    const s0 = Math.sin(sway + k) * 0.9;
    for (let s = 0; s <= len; s += 0.5) {
      const u = s / len;
      const x = cx + Math.cos(a) * s + s0 * u * u;
      const y = cy + Math.sin(a) * s * 0.55 + u * u * droop;
      const w = Math.sin(Math.PI * Math.min(1, u * 1.15)) * 3.2;
      const nx = -Math.sin(a);
      const ny = Math.cos(a) * 0.55;
      for (let q = -w; q <= w; q += 0.5) {
        const px = x + nx * q;
        const py = y + ny * q + Math.abs(q) * 0.35;
        const top = q * (ny >= 0 ? 1 : -1) < 0;
        const t = (dark ? 0.15 : 0.45) + (top ? 0.35 : 0) + (1 - u) * 0.15 - (Math.abs(q) > w - 1 ? 0.15 : 0);
        p.set(px, py, ramp(LEAF, t, Math.round(px), Math.round(py)));
      }
      p.set(x, y, dark ? COL.leafDeep : COL.leafDark);
    }
  };
  fronds.forEach((a, i) => {
    const back = Math.sin(a) < -0.2;
    if (back) frond(a, 13 + r() * 4, 3 + r() * 2, true, i);
  });
  // Coconuts under the crown.
  for (const [ox, oy] of [
    [-2, 2],
    [1, 3],
    [-0.5, 4],
  ] as const) {
    p.ellipse(cx + ox, cy + oy, 1.7, 1.7, (x, y, nx, ny) => (nx + ny < -0.4 ? COL.barkLight : nx + ny > 0.5 ? COL.barkDeep : COL.bark));
  }
  fronds.forEach((a, i) => {
    const back = Math.sin(a) < -0.2;
    if (!back) frond(a, 14 + r() * 4, 5 + r() * 3, false, i);
  });
  return p.outline();
}

function palmStump() {
  const p = new Px(40, 54);
  for (let y = 46; y <= 52; y++) {
    for (let dx = -3; dx <= 2; dx++) {
      const side = (dx + 3) / 6;
      p.set(20 + dx, y, side < 0.3 ? COL.barkLight : side < 0.75 ? COL.bark : COL.barkDeep);
    }
  }
  p.ellipse(19.5, 46, 3.2, 1.6, (x, y) => ((x + y) % 2 ? COL.woodLight : COL.wood));
  p.set(19, 46, COL.barkLight);
  return p.outline();
}

/* ------------------------------------------------------------- bushes etc */

function bush(seed: number, berries: boolean) {
  const p = new Px(22, 18);
  const r = rng(seed);
  const blobs: [number, number, number][] = [
    [7, 11, 5],
    [14, 11, 5],
    [10.5, 8, 5.5],
    [5, 13, 3.5],
    [17, 13, 3.5],
  ];
  for (const [bx, by, br] of blobs) {
    p.ellipse(bx + (r() - 0.5), by, br, br * 0.85, (x, y, nx, ny) => {
      const t = 0.55 - (nx + ny) * 0.3 + (hash(x, y, seed) - 0.5) * 0.25;
      return ramp(LEAF, t, x, y);
    });
  }
  // Leaf texture: little lit tips.
  for (let i = 0; i < 18; i++) {
    const x = 3 + Math.floor(r() * 16);
    const y = 4 + Math.floor(r() * 11);
    if (p.get(x, y) && p.get(x, y + 1)) {
      p.set(x, y, COL.leafTip);
      p.set(x, y + 1, COL.leafDark);
    }
  }
  if (berries) {
    for (let i = 0; i < 7; i++) {
      const x = 4 + Math.floor(r() * 14);
      const y = 6 + Math.floor(r() * 9);
      if (!p.get(x, y) || !p.get(x + 1, y + 1)) continue;
      p.set(x, y, COL.coral);
      p.set(x + 1, y, COL.berry);
      p.set(x, y + 1, COL.berry);
      p.set(x + 1, y + 1, COL.berry);
      p.set(x, y, COL.flowerW);
    }
  }
  return p.outline();
}

function rockShape(seed: number, w: number, h: number, ore: boolean) {
  const p = new Px(w + 2, h + 2);
  const n = makeNoise(seed);
  const cx = (w + 2) / 2;
  const cy = (h + 2) / 2 + 1;
  for (let y = 0; y < h + 2; y++) {
    for (let x = 0; x < w + 2; x++) {
      const dx = (x + 0.5 - cx) / (w / 2);
      const dy = (y + 0.5 - cy) / (h / 2);
      const a = Math.atan2(dy, dx);
      const rad = 0.86 + (n(Math.cos(a) * 2 + 5, Math.sin(a) * 2 + 5) - 0.5) * 0.45;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d > rad) continue;
      // Top face catches the light; sides fall into shadow.
      const top = dy < -0.15 + (n(x * 0.4, y * 0.4) - 0.5) * 0.4;
      let t = top ? 0.78 - dx * 0.2 : 0.42 - dx * 0.25 - (dy > 0.5 ? 0.2 : 0);
      if (d > rad - 0.18 && !top) t -= 0.15;
      if (ore) t -= 0.22;
      let c = ramp(ROCK, t, x, y);
      if (ore && n(x * 0.7 + 30, y * 0.7) > 0.62) c = top ? COL.ironGlint : COL.rust;
      p.set(x, y, c);
    }
  }
  // A crack.
  const r = rng(seed + 9);
  let x = Math.floor(cx + (r() - 0.5) * w * 0.4);
  let y = Math.floor(cy - h * 0.15);
  for (let i = 0; i < 4; i++) {
    if (p.get(x, y)) p.set(x, y, COL.rockDeep);
    x += r() < 0.5 ? 1 : 0;
    y += 1;
  }
  if (ore) {
    for (let i = 0; i < 4; i++) {
      const gx = Math.floor(2 + r() * (w - 2));
      const gy = Math.floor(2 + r() * (h - 3));
      if (p.get(gx, gy)) {
        p.set(gx, gy, COL.flame);
        p.set(gx + 1, gy, COL.ironGlint);
      }
    }
  }
  return p.outline();
}

function driftwood(seed: number) {
  const p = new Px(26, 12);
  const r = rng(seed);
  // A bleached log lying slightly askew, with a broken branch.
  for (let x = 2; x < 23; x++) {
    const yc = 6 + (x - 12) * 0.12;
    for (let dy = -2; dy <= 2; dy++) {
      const t = 0.75 - dy * 0.18 + (hash(x, dy, seed) - 0.5) * 0.2;
      p.set(x, yc + dy, ramp(DRIFT, t, x, Math.round(yc + dy)));
    }
    if (x % 5 === 0) p.set(x, yc, COL.barkLight);
  }
  // Ends show rings.
  p.ellipse(2.5, 4.8, 1.6, 2.4, (x, y) => ((x + y) % 2 ? COL.wood : COL.barkLight));
  p.set(2, 5, COL.bark);
  for (let i = 0; i < 5; i++) p.set(15 + i, 3 - Math.floor(i / 2), i < 2 ? COL.woodLight : COL.wood);
  if (r() > 2) p.set(0, 0, COL.ink);
  return p.outline();
}

function crate(seed: number, open = false) {
  const p = new Px(18, 18);
  // Top face
  p.rect(2, 3, 14, 4, COL.woodLight);
  for (let x = 2; x < 16; x += 4) p.rect(x, 3, 1, 4, COL.wood);
  // Front face planks
  for (let y = 7; y < 16; y++) {
    for (let x = 2; x < 16; x++) {
      const gap = (y - 7) % 3 === 2;
      let c = gap ? COL.bark : x < 4 ? COL.barkLight : COL.wood;
      if (!gap && hash(x, y, seed) < 0.12) c = COL.barkLight;
      p.set(x, y, c);
    }
  }
  // Corner posts and a rope tie
  p.rect(2, 7, 1, 9, COL.barkDeep);
  p.rect(15, 7, 1, 9, COL.barkDeep);
  p.rect(8, 3, 2, 13, COL.rope);
  p.rect(9, 3, 1, 13, COL.ropeDark);
  p.set(3, 8, COL.rockLight);
  p.set(14, 8, COL.rockLight);
  if (open) {
    p.rect(3, 3, 12, 4, COL.barkDeep);
    p.rect(4, 4, 3, 2, COL.cloth);
  }
  // Half buried in sand.
  for (let x = 1; x < 17; x++) {
    const h = 1 + (hash(x, 0, seed) > 0.5 ? 1 : 0);
    for (let y = 0; y < h; y++) p.set(x, 15 - y, y === 0 ? COL.sandDark : COL.sand);
  }
  return p.outline();
}

function spring(frame: number) {
  const p = new Px(24, 16);
  p.ellipse(12, 9, 9.5, 5.5, (x, y, nx, ny) => ramp([COL.mid, COL.shallow, COL.lagoon, COL.lagoonLight], 0.6 - ny * 0.4 - nx * 0.1, x, y));
  // Ring of stones
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const x = 12 + Math.cos(a) * 10;
    const y = 9 + Math.sin(a) * 6;
    p.ellipse(x, y, 1.8, 1.5, (px, py, nx, ny) => ramp(ROCK, 0.6 - (nx + ny) * 0.3, px, py));
  }
  // Sparkles move between frames.
  const sp = frame ? [[9, 7], [14, 10]] : [[12, 8], [7, 10]];
  for (const [x, y] of sp) {
    p.set(x, y, COL.white);
    p.set(x + 1, y, COL.foam);
  }
  return p.outline();
}

function campfire(frame: number) {
  const p = new Px(18, 22);
  // Stones and crossed logs
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    p.ellipse(9 + Math.cos(a) * 6, 17 + Math.sin(a) * 3, 1.7, 1.4, (x, y, nx, ny) => ramp(ROCK, 0.55 - (nx + ny) * 0.3, x, y));
  }
  p.line(4, 18, 13, 15, COL.bark);
  p.line(4, 15, 13, 18, COL.barkLight);
  p.rect(7, 16, 4, 2, COL.ember);
  // Flame: layered tongues that flicker per frame.
  const hgt = [9, 11, 8, 10][frame % 4];
  const lean = [0, 1, -1, 0][frame % 4];
  for (let y = 0; y < hgt; y++) {
    const u = y / hgt;
    const w = (1 - u) * 3.6 + 0.6;
    const cx = 9 + lean * u * 2 + Math.sin(u * 5 + frame) * 0.6;
    for (let x = Math.floor(cx - w); x <= Math.ceil(cx + w); x++) {
      const d = Math.abs(x + 0.5 - cx) / w;
      if (d > 1) continue;
      const t = (1 - d) * 0.6 + (1 - u) * 0.5;
      p.set(x, 16 - y, ramp([COL.ember, COL.sunset, COL.flame, COL.flameHot], t, x, 16 - y));
    }
  }
  // Sparks
  const r = rng(frame + 4);
  for (let i = 0; i < 2; i++) p.set(6 + Math.floor(r() * 7), 2 + Math.floor(r() * 5), r() > 0.5 ? COL.flame : COL.sunset);
  return p.outline();
}

function beacon(lit: boolean, frame: number) {
  const p = new Px(34, 58);
  // Stone tower, lit side on the left.
  for (let y = 26; y < 56; y++) {
    const w = 7 + Math.floor((y - 26) / 10);
    for (let x = 17 - w; x <= 17 + w; x++) {
      const side = (x - (17 - w)) / (2 * w);
      const course = (y - 26) % 5 === 4;
      const brick = ((y - 26) / 5 + (x >> 2)) % 2 === 0;
      let c = side < 0.3 ? COL.rockLight : side < 0.7 ? COL.rock : COL.rockDark;
      if (course) c = COL.rockDeep;
      else if (brick && hash(x, y, 3) < 0.25) c = side < 0.5 ? COL.rockTip : COL.rock;
      p.set(x, y, c);
    }
  }
  // Door
  p.rect(15, 46, 5, 10, COL.barkDeep);
  p.rect(16, 47, 3, 9, COL.bark);
  // Platform and brazier
  p.rect(7, 22, 21, 4, COL.wood);
  p.rect(7, 25, 21, 1, COL.barkDeep);
  for (let x = 8; x < 28; x += 3) p.set(x, 23, COL.woodLight);
  p.rect(11, 16, 13, 6, COL.rockDark);
  p.rect(11, 16, 13, 1, COL.rockLight);
  if (!lit) {
    // Stacked firewood waiting for a flame.
    for (let i = 0; i < 4; i++) p.line(12 + i * 3, 15, 13 + i * 3, 10 + (i % 2), i % 2 ? COL.bark : COL.barkLight);
  } else {
    const hgt = [15, 18, 14, 17][frame % 4];
    for (let y = 0; y < hgt; y++) {
      const u = y / hgt;
      const w = (1 - u) * 7 + 1;
      const cx = 17.5 + Math.sin(u * 6 + frame * 1.3) * 1.2;
      for (let x = Math.floor(cx - w); x <= Math.ceil(cx + w); x++) {
        const d = Math.abs(x + 0.5 - cx) / w;
        if (d > 1) continue;
        p.set(x, 15 - y, ramp([COL.ember, COL.sunset, COL.flame, COL.flameHot], (1 - d) * 0.6 + (1 - u) * 0.5, x, 15 - y));
      }
    }
  }
  return p.outline();
}

/* ------------------------------------------------------------------ boats */

function hull(p: Px, x0: number, x1: number, y: number, depth: number, tone: "wood" | "iron") {
  for (let x = x0; x <= x1; x++) {
    const u = (x - x0) / (x1 - x0);
    const taper = Math.min(u, 1 - u) < 0.12 ? 1 : 0;
    for (let d = taper; d < depth; d++) {
      const c = d === 0 ? (tone === "iron" ? COL.rockLight : COL.woodLight) : d === depth - 1 ? COL.barkDeep : (d + Math.floor(x / 5)) % 3 === 0 ? COL.bark : COL.wood;
      p.set(x, y + d, c);
    }
  }
}

function waterline(p: Px, x0: number, x1: number, y: number) {
  for (let x = x0; x <= x1; x++) if (bayer(x, y) < 0.6) p.set(x, y, COL.foam);
}

function raft() {
  const p = new Px(32, 18);
  // Logs seen from above at an angle, lashed with rope.
  for (let i = 0; i < 6; i++) {
    const y = 4 + i * 2;
    for (let x = 3; x < 29; x++) {
      const end = x === 3 || x === 28;
      p.set(x, y, end ? COL.barkLight : (x + i) % 7 === 0 ? COL.barkLight : COL.wood);
      p.set(x, y + 1, end ? COL.bark : COL.bark);
    }
  }
  for (const x of [7, 16, 24]) for (let y = 4; y < 16; y++) p.set(x, y, y % 2 ? COL.rope : COL.ropeDark);
  waterline(p, 2, 29, 16);
  return p.outline();
}

function sailboat() {
  const p = new Px(36, 32);
  hull(p, 3, 32, 22, 5, "wood");
  // Mast and a sail filling with wind.
  p.rect(17, 3, 1, 19, COL.barkDeep);
  for (let y = 4; y < 20; y++) {
    const u = (y - 4) / 16;
    const w = Math.floor(2 + u * 12);
    for (let x = 18; x < 18 + w; x++) {
      const t = 0.8 - ((x - 18) / Math.max(1, w)) * 0.5 + (y % 4 === 0 ? -0.1 : 0);
      p.set(x, y, ramp([COL.clothDark, COL.cloth, COL.white], t, x, y));
    }
  }
  p.rect(10, 20, 16, 1, COL.barkDeep);
  waterline(p, 2, 33, 27);
  return p.outline();
}

function outrigger() {
  const p = new Px(40, 34);
  hull(p, 4, 35, 22, 5, "wood");
  // Outrigger float on iron struts.
  p.rect(8, 29, 24, 2, COL.rockDark);
  p.rect(8, 29, 24, 1, COL.rockLight);
  for (const x of [11, 28]) p.rect(x, 26, 1, 3, COL.rock);
  p.rect(19, 2, 1, 21, COL.barkDeep);
  for (let y = 3; y < 20; y++) {
    const u = (y - 3) / 17;
    const w = Math.floor(3 + u * 13);
    for (let x = 20; x < 20 + w; x++) {
      const stripe = Math.floor((y - 3) / 4) % 2 === 0;
      p.set(x, y, stripe ? COL.sunset : ramp([COL.clothDark, COL.cloth], 0.9 - (x - 20) / Math.max(1, w) * 0.6, x, y));
    }
  }
  p.rect(12, 20, 18, 1, COL.rockDeep);
  waterline(p, 3, 36, 31);
  return p.outline();
}

/* ------------------------------------------------------------- characters */

export interface Look {
  hair: string;
  hairLight: string;
  skin: string;
  skinShadow: string;
  shirt: string;
  shirtShadow: string;
  pants: string;
  pantsShadow: string;
  shoe: string;
  hat?: [string, string];
  beard?: string;
  stripes?: string;
}

export const CASTAWAY: Look = {
  hair: COL.hair,
  hairLight: COL.hairLight,
  skin: COL.skin,
  skinShadow: COL.skinShadow,
  shirt: COL.shirt,
  shirtShadow: COL.shirtShadow,
  pants: COL.pants,
  pantsShadow: COL.pantsShadow,
  shoe: COL.sandal,
};

const MARLO: Look = {
  ...CASTAWAY,
  hair: "#8a8f99",
  hairLight: "#c2c6cc",
  skin: "#d9a173",
  skinShadow: "#a8714a",
  shirt: COL.coral,
  shirtShadow: "#a8383d",
  stripes: COL.cloth,
  pants: COL.barkLight,
  pantsShadow: COL.bark,
  hat: [COL.sand, COL.sandDark],
  beard: "#c2c6cc",
};

export type Dir = "down" | "up" | "side";

/**
 * A 16x24 character. Walk frames 0..3 (contact, pass, contact, pass); frame 4 and 5 are the
 * work swing (arms up, arms down).
 */
export function character(dir: Dir, frame: number, L: Look) {
  const p = new Px(16, 24);
  const work = frame >= 4;
  const bob = !work && frame % 2 === 1 ? -1 : 0;
  const step = work ? 0 : frame === 0 ? 1 : frame === 2 ? -1 : 0;
  const Y = (y: number) => y + bob;

  if (dir === "side") {
    // Legs: front and back, striding.
    const front = step * 2;
    p.rect(8 + front, Y(17), 2, 5, L.pants);
    p.rect(7 - front, Y(17), 2, 5, L.pantsShadow);
    p.rect(8 + front, Y(22), 3, 1, L.shoe);
    p.rect(7 - front, Y(22), 2, 1, L.shoe);
    p.rect(6, Y(16), 5, 2, L.pants);
    p.rect(6, Y(16), 5, 1, COL.ropeDark);
    // Torso
    for (let y = 10; y < 16; y++) for (let x = 6; x < 11; x++) p.set(x, Y(y), x === 10 || y === 15 ? L.shirtShadow : L.stripes && y % 2 === 0 ? L.stripes : L.shirt);
    // Arm swinging
    const ay = work ? (frame === 4 ? -4 : 1) : -step;
    p.rect(8, Y(11 + Math.min(0, ay)), 2, 2, L.shirt);
    p.rect(8 + (ay > 0 ? 1 : 0), Y(13 + ay), 2, 3, L.skin);
    p.set(9 + (ay > 0 ? 1 : 0), Y(15 + ay), L.skinShadow);
    // Head (facing right)
    p.rect(6, Y(3), 7, 7, L.skin);
    p.rect(12, Y(6), 1, 2, L.skinShadow);
    p.set(13, Y(6), L.skin);
    p.set(11, Y(5), COL.ink);
    p.set(11, Y(8), L.skinShadow);
    p.rect(5, Y(2), 7, 3, L.hair);
    p.rect(5, Y(2), 3, 6, L.hair);
    p.rect(6, Y(2), 4, 1, L.hairLight);
    p.rect(7, Y(9), 3, 1, L.skinShadow);
    if (L.beard) p.rect(9, Y(8), 4, 2, L.beard);
    if (L.hat) {
      p.rect(3, Y(3), 12, 1, L.hat[1]);
      p.rect(5, Y(0), 7, 3, L.hat[0]);
      p.rect(5, Y(2), 7, 1, L.hat[1]);
    }
    return p.outline();
  }

  // Legs
  const lFoot = 22 + Math.max(0, step);
  const rFoot = 22 + Math.max(0, -step);
  p.rect(5, Y(17), 2, lFoot - 17, L.pants);
  p.rect(9, Y(17), 2, rFoot - 17, L.pants);
  p.set(6, Y(18), L.pantsShadow);
  p.set(9, Y(18), L.pantsShadow);
  p.rect(5, Y(lFoot - 1), 2, 1, L.shoe);
  p.rect(9, Y(rFoot - 1), 2, 1, L.shoe);
  p.rect(5, Y(16), 6, 2, L.pants);
  p.rect(5, Y(16), 6, 1, COL.ropeDark);
  // Torso with a torn hem
  for (let y = 10; y < 16; y++) {
    for (let x = 4; x < 12; x++) {
      let c = x >= 10 || y === 15 ? L.shirtShadow : L.stripes && y % 2 === 0 ? L.stripes : L.shirt;
      if (y === 15 && (x === 5 || x === 9) && !L.stripes) c = L.pants;
      p.set(x, Y(y), c);
    }
  }
  // Arms
  const swing = work ? (frame === 4 ? -4 : 0) : step;
  for (const [x, s] of [
    [2, swing],
    [12, work ? swing : -swing],
  ] as const) {
    p.rect(x, Y(10), 2, 2, L.shirt);
    p.rect(x, Y(12 + Math.min(0, s)), 2, 4 + Math.max(0, s) - Math.min(0, s) * 0, L.skin);
    p.set(x + 1, Y(15 + Math.max(0, s)), L.skinShadow);
  }
  // Head
  p.rect(4, Y(2), 8, 8, L.skin);
  p.rect(11, Y(3), 1, 6, L.skinShadow);
  p.rect(5, Y(9), 6, 1, L.skinShadow);
  p.rect(7, Y(10), 2, 1, L.skinShadow);
  if (dir === "down") {
    p.rect(4, Y(1), 8, 3, L.hair);
    p.rect(4, Y(1), 1, 5, L.hair);
    p.rect(11, Y(1), 1, 5, L.hair);
    p.rect(5, Y(1), 4, 1, L.hairLight);
    p.set(6, Y(4), L.hair);
    p.set(9, Y(4), L.hair);
    p.set(6, Y(6), COL.ink);
    p.set(9, Y(6), COL.ink);
    p.rect(7, Y(8), 2, 1, L.skinShadow);
    if (L.beard) p.rect(5, Y(7), 6, 3, L.beard);
  } else {
    p.rect(4, Y(1), 8, 8, L.hair);
    p.rect(5, Y(1), 5, 2, L.hairLight);
    p.rect(4, Y(8), 8, 1, L.skinShadow);
  }
  if (L.hat) {
    p.rect(2, Y(3), 12, 1, L.hat[1]);
    p.rect(4, Y(0), 8, 3, L.hat[0]);
    p.rect(4, Y(2), 8, 1, L.hat[1]);
  }
  return p.outline();
}

function trader(frame: number) {
  const p = new Px(48, 44);
  hull(p, 3, 44, 32, 6, "wood");
  // Deck, awning on posts, crates of goods
  p.rect(6, 30, 36, 2, COL.woodLight);
  for (const x of [8, 39]) p.rect(x, 12, 1, 18, COL.barkDeep);
  for (let x = 5; x < 43; x++) {
    for (let y = 9; y < 13; y++) p.set(x, y, Math.floor(x / 4) % 2 === 0 ? COL.coral : COL.cloth);
    p.set(x, 13, x % 4 === 0 ? COL.coral : null);
  }
  p.rect(5, 9, 38, 1, COL.flowerW);
  p.stamp(character("down", frame === 0 ? 0 : 1, MARLO), 16, 9);
  const box = crate(7);
  p.stamp(box, 27, 15);
  p.rect(33, 24, 6, 6, COL.wood);
  p.rect(33, 24, 6, 1, COL.woodLight);
  // Lantern
  p.rect(40, 14, 2, 3, frame ? COL.flame : COL.flameHot);
  waterline(p, 2, 45, 38);
  return p.outline();
}

/* -------------------------------------------------------------- creatures */

function crab(frame: number, angry = false) {
  const p = new Px(14, 10);
  p.ellipse(7, 6, 4.5, 3, (x, y, nx, ny) => ramp([COL.crabDark, COL.crab, COL.crabLight], 0.55 - (nx + ny) * 0.35, x, y));
  // Legs
  const k = frame % 2;
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const x = 7 + s * (4 + (i === 1 ? 1 : 0));
      p.set(x + s, 6 + i - k * (i % 2), COL.crabDark);
    }
  }
  // Claws, raised when angry
  const cy = angry ? 1 : 3;
  for (const s of [-1, 1]) {
    p.ellipse(7 + s * 5, cy, 1.6, 1.3, COL.crab);
    p.set(7 + s * 5 + s, cy - 1, COL.crabLight);
    p.set(7 + s * 4, cy + 1, COL.crabDark);
  }
  // Eyes on stalks
  p.set(6, 3, COL.ink);
  p.set(8, 3, COL.ink);
  p.set(6, 2, COL.white);
  p.set(8, 2, COL.white);
  return p.outline();
}

function gull(frame: number) {
  const p = new Px(14, 8);
  const up = frame === 0;
  p.rect(5, 3, 4, 2, COL.white);
  p.set(9, 3, COL.flowerY);
  for (let i = 0; i < 5; i++) {
    const y = up ? 3 - Math.floor(i / 2) : 3 + Math.floor(i / 3);
    p.set(4 - i, y, i > 2 ? COL.rock : COL.white);
    p.set(9 + i, y, i > 2 ? COL.rock : COL.white);
  }
  return p.outline();
}

function fish(frame: number) {
  const p = new Px(10, 5);
  p.ellipse(4.5, 2.5, 3.5, 1.6, COL.fishShadow);
  p.set(8, 1 + frame, COL.fishShadow);
  p.set(9, 2 - frame + 1, COL.fishShadow);
  return p;
}

/* ------------------------------------------------------------ small parts */

function shadow(w: number) {
  const p = new Px(w, Math.max(3, Math.round(w / 3)));
  p.ellipse(w / 2, p.h / 2, w / 2, p.h / 2, COL.ink);
  return p;
}

function marker(frame: number) {
  const p = new Px(20, 20);
  const o = frame ? 1 : 0;
  for (const [x, y, dx, dy] of [
    [o, o, 1, 1],
    [19 - o, o, -1, 1],
    [o, 19 - o, 1, -1],
    [19 - o, 19 - o, -1, -1],
  ]) {
    for (let i = 0; i < 4; i++) {
      p.set(x + dx * i, y, COL.white);
      p.set(x, y + dy * i, COL.white);
    }
  }
  return p;
}

function digSpot() {
  const p = new Px(16, 10);
  p.ellipse(8, 6, 6.5, 3, (x, y, nx, ny) => ramp([COL.sandDark, COL.sand, COL.sandLight], 0.6 - (nx + ny) * 0.4, x, y));
  p.line(5, 3, 11, 8, COL.bark);
  p.line(11, 3, 5, 8, COL.barkLight);
  return p.outline();
}

function chest() {
  const p = new Px(16, 14);
  p.rect(2, 5, 12, 8, COL.bark);
  p.rect(2, 2, 12, 4, COL.barkLight);
  p.rect(2, 2, 12, 1, COL.wood);
  for (const x of [4, 11]) p.rect(x, 2, 1, 11, COL.rockLight);
  p.rect(7, 5, 2, 3, COL.flame);
  p.set(7, 5, COL.flameHot);
  return p.outline();
}

function rainCloud() {
  const p = new Px(18, 16);
  for (const [x, y, r] of [
    [6, 6, 4],
    [11, 5, 5],
    [14, 7, 3.5],
  ] as const) p.ellipse(x, y, r, r * 0.8, (px, py, nx, ny) => ramp([COL.clothDark, COL.cloth, COL.white], 0.6 - ny * 0.5, px, py));
  p.rect(3, 8, 14, 2, COL.clothDark);
  for (const [x, y] of [
    [5, 12],
    [9, 13],
    [13, 12],
    [7, 15],
    [11, 15],
  ]) {
    p.set(x, y, COL.lagoonLight);
    p.set(x, y - 1, COL.lagoon);
  }
  return p.outline();
}

function dot(c: string, w = 2, h = 2) {
  const p = new Px(w, h);
  p.rect(0, 0, w, h, c);
  return p;
}

/** Stepped light pool used to cut holes in the night (white, alpha in rings). */
function lightPool(radius: number) {
  const size = radius * 2;
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d")!;
  for (const [r, a] of [
    [1, 0.3],
    [0.8, 0.55],
    [0.6, 0.8],
    [0.42, 1],
  ]) {
    g.fillStyle = `rgba(255,255,255,${a})`;
    g.beginPath();
    g.arc(radius, radius, radius * r, 0, Math.PI * 2);
    g.fill();
  }
  return c;
}

/* -------------------------------------------------------------------- hut */

function hut(lit: boolean) {
  const p = new Px(60, 58);
  const THATCH = [COL.barkLight, COL.wood, COL.sandDark, COL.sand, COL.sandLight];
  // Stilts and floor
  for (const x of [10, 22, 37, 49]) p.rect(x, 50, 2, 7, x < 30 ? COL.bark : COL.barkDeep);
  for (let x = 6; x < 54; x++) {
    p.set(x, 48, COL.woodLight);
    p.set(x, 49, x % 6 === 0 ? COL.barkDeep : COL.wood);
    p.set(x, 50, COL.barkDeep);
  }
  // Walls: lashed poles, lit on the left
  for (let y = 27; y < 48; y++) {
    for (let x = 9; x < 51; x++) {
      const col = Math.floor((x - 9) / 3);
      const edge = (x - 9) % 3 === 2;
      const side = (x - 9) / 42;
      let c = edge ? COL.bark : side < 0.35 ? (col % 2 ? COL.woodLight : COL.wood) : side < 0.75 ? COL.wood : COL.barkLight;
      if (!edge && hash(x, y, 31) < 0.06) c = COL.barkLight;
      p.set(x, y, c);
    }
  }
  for (const y of [31, 43]) for (let x = 9; x < 51; x++) p.set(x, y, x % 2 ? COL.rope : COL.ropeDark);
  // Door with a sailcloth curtain
  p.rect(25, 32, 10, 16, COL.ink);
  for (let y = 32; y < 46; y++) for (let x = 25; x < 31; x++) p.set(x, y, (x + y) % 5 === 0 ? COL.clothDark : COL.cloth);
  p.rect(31, 32, 4, 16, lit ? "#6b3a1c" : COL.barkDeep);
  p.rect(24, 31, 12, 1, COL.barkDeep);
  // Window, glowing at night
  p.rect(39, 34, 8, 6, COL.barkDeep);
  p.rect(40, 35, 6, 4, lit ? COL.flame : COL.ink);
  if (lit) {
    p.rect(40, 35, 3, 2, COL.flameHot);
    p.set(43, 37, COL.sunset);
  }
  p.rect(42, 35, 1, 4, COL.barkDeep);
  p.rect(40, 37, 6, 1, COL.barkDeep);
  // Thatched roof: a hip roof of palm straw, lit on the left
  for (let y = 4; y < 30; y++) {
    const u = (y - 4) / 26;
    const half = 8 + u * 22;
    for (let x = Math.floor(30 - half); x <= Math.ceil(29 + half); x++) {
      const side = (x - (30 - half)) / (2 * half);
      const course = (y - 4) % 4 === 3;
      let t = 0.85 - side * 0.55 - (course ? 0.25 : 0) + (hash(x, y, 9) - 0.5) * 0.25;
      if (y > 26) t -= 0.15;
      p.set(x, y, ramp(THATCH, t, x, y));
    }
  }
  // Ragged eave fringe and a ridge cap
  for (let x = 0; x < 60; x++) if (p.get(x, 29) && hash(x, 1, 3) < 0.6) p.set(x, 30, hash(x, 2, 3) < 0.5 ? COL.sandDark : COL.wood);
  p.rect(22, 3, 16, 2, COL.barkLight);
  p.rect(22, 3, 16, 1, COL.wood);
  for (const x of [22, 37]) p.rect(x, 2, 1, 3, COL.rope);
  return p.outline();
}

/* ------------------------------------------------------------ undergrowth */

function fern(seed: number) {
  const p = new Px(16, 12);
  const r = rng(seed);
  for (let f = 0; f < 6; f++) {
    const a = -Math.PI * (0.12 + (f / 5) * 0.76) + (r() - 0.5) * 0.2;
    const len = 6 + r() * 2.5;
    for (let s = 0; s <= len; s += 0.5) {
      const x = 8 + Math.cos(a) * s;
      const y = 11 + Math.sin(a) * s * 0.75 + (s / len) ** 2 * 3;
      p.set(x, y, s < 1 ? COL.leafDeep : ramp(LEAF, 0.45 + (1 - s / len) * 0.2 - Math.sin(a) * 0.15, Math.round(x), Math.round(y)));
      if (Math.round(s) % 2 === 0 && s > 1.5) {
        p.set(x, y - 1, COL.leafLight);
        p.set(x + (Math.cos(a) > 0 ? 1 : -1), y + 1, COL.leafDark);
      }
    }
  }
  return p.outline(COL.jungleDeep);
}

function tallgrass(frame: number, seed: number, dry = false) {
  const p = new Px(12, 12);
  const r = rng(seed);
  const cols = dry ? ["#6b8a3a", "#8ea64a", "#c9c27a"] : [COL.grassDark, COL.grassLight, COL.grassTip];
  for (let b = 0; b < 7; b++) {
    const x0 = 2 + r() * 8;
    const hgt = 5 + r() * 6;
    const lean = (r() - 0.5) * 2 + (frame ? 1 : -0.4);
    for (let s = 0; s < hgt; s++) {
      const u = s / hgt;
      p.set(x0 + lean * u * u, 11 - s, u < 0.3 ? cols[0] : u < 0.8 ? cols[1] : cols[2]);
    }
  }
  return p.outline(COL.grassDeep);
}

function pebbles(seed: number) {
  const p = new Px(12, 7);
  const r = rng(seed);
  for (let i = 0; i < 4; i++) {
    const x = 2 + r() * 8;
    const y = 2 + r() * 3;
    p.ellipse(x, y, 1.6 + r(), 1.2, (px, py, nx, ny) => ramp(ROCK, 0.6 - (nx + ny) * 0.35, px, py));
  }
  return p.outline();
}

/* ------------------------------------------------------------ cast shadow */

/** Empty rows under each sprite's base, so its shadow can start at the base line. */
export const SHADOW_GAP: Record<string, number> = {};

/**
 * Projects a sprite onto the ground away from a sun in the upper left: each pixel moves right and
 * down in proportion to its height above the base. The result is a silhouette drawn translucent.
 */
function castShadow(src: Px) {
  let base = src.h - 1;
  const rowHas = (y: number) => {
    for (let x = 0; x < src.w; x++) if (src.get(x, y)) return true;
    return false;
  };
  while (base > 0 && !rowHas(base)) base--;
  const kx = 0.55;
  const ky = 0.26;
  const out = new Px(src.w + Math.ceil(base * kx) + 2, Math.ceil(base * ky) + 4);
  for (let y = 0; y <= base; y++) {
    for (let x = 0; x < src.w; x++) {
      if (!src.get(x, y)) continue;
      const hgt = base - y;
      const sx = x + hgt * kx;
      const sy = 1 + hgt * ky;
      out.set(sx, sy, COL.ink);
      out.set(sx + 1, sy, COL.ink);
    }
  }
  return { shadow: out, gap: src.h - 1 - base };
}

/* -------------------------------------------------------------------- gem */

/** A faceted crystal: light upper facets, deep lower ones, and a twinkle that moves per frame. */
function gem(frame: number) {
  const p = new Px(14, 14);
  const GEM = ["#0b4a4a", "#0f7a6e", "#19b39a", "#5fe0c4", "#c8fff0"];
  // Crown (top half) and pavilion (point below).
  for (let y = 3; y <= 12; y++) {
    const half = y <= 6 ? 2 + (y - 3) : 5 - Math.floor((y - 6) * 0.85);
    for (let x = 7 - half; x <= 6 + half; x++) {
      const left = x < 7;
      const facet = y <= 6 ? (left ? 3 : 2) : left ? 2 : 1;
      p.set(x, y, GEM[facet + (y === 6 ? 1 : 0) > 4 ? 4 : facet + (y === 6 ? 1 : 0)]);
    }
  }
  p.rect(5, 3, 4, 1, GEM[4]);
  p.set(4, 5, GEM[4]);
  p.line(7, 7, 7, 12, GEM[1]);
  const tw = [
    [3, 2],
    [10, 4],
    [9, 9],
    [4, 8],
  ][frame % 4];
  p.set(tw[0], tw[1], COL.white);
  p.set(tw[0] - 1, tw[1], GEM[4]);
  p.set(tw[0] + 1, tw[1], GEM[4]);
  p.set(tw[0], tw[1] - 1, GEM[4]);
  p.set(tw[0], tw[1] + 1, GEM[4]);
  return p.outline("#062a2a");
}

/** A wooden signpost pointing up the mountain trail. */
function signpost() {
  const p = new Px(18, 22);
  p.rect(8, 8, 2, 14, COL.bark);
  p.rect(8, 8, 1, 14, COL.barkLight);
  for (let y = 3; y < 9; y++) for (let x = 2; x < 16; x++) p.set(x + (y < 6 ? 0 : 0), y, (x + y) % 5 === 0 ? COL.wood : y === 3 ? COL.woodLight : COL.wood);
  p.set(16, 5, COL.wood);
  p.set(16, 6, COL.wood);
  p.set(17, 5, COL.wood);
  // A little mountain painted on the board
  p.line(4, 7, 7, 4, COL.ink);
  p.line(7, 4, 10, 7, COL.ink);
  p.line(9, 6, 11, 5, COL.ink);
  p.line(11, 5, 13, 7, COL.ink);
  return p.outline();
}

/**
 * The Rialo mark, traced from the logo as rounded bars (top bar with its bump on the right, the
 * left arm and the stem), in logo units where the mark spans about 90..300 by 76..322.
 */
const RIALO_PARTS: [number, number, number, number, number][] = [
  [132, 76, 300, 132, 28], // top bar
  [250, 104, 300, 172, 25], // bump down on the right
  [90, 170, 250, 214, 22], // left arm
  [214, 120, 262, 322, 24], // stem
];
function inRounded(x: number, y: number, [x0, y0, x1, y1, r]: [number, number, number, number, number]) {
  const cx = Math.max(x0 + r, Math.min(x1 - r, x));
  const cy = Math.max(y0 + r, Math.min(y1 - r, y));
  return (x - cx) ** 2 + (y - cy) ** 2 <= r * r && x >= x0 && x <= x1 && y >= y0 && y <= y1;
}
/** Rasterises the Rialo mark into a w x h box of a pixel buffer. */
export function rialoMark(p: Px, ox: number, oy: number, w: number, h: number, ink: string) {
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const lx = 82 + ((x + 0.5) / w) * 226;
      const ly = 70 + ((y + 0.5) / h) * 258;
      if (RIALO_PARTS.some((part) => inRounded(lx, ly, part))) p.set(ox + x, oy + y, ink);
    }
  }
}

/** A summit cairn: stacked stones and a pole flying a Rialo flag. */
function cairn(frame: number) {
  const p = new Px(26, 34);
  const stones: [number, number, number, number][] = [
    [10, 30, 7, 3],
    [9, 26, 5.5, 2.6],
    [10.5, 22.5, 4.2, 2.2],
    [10, 19.5, 3, 1.8],
  ];
  for (const [x, y, rx, ry] of stones) p.ellipse(x, y, rx, ry, (px, py, nx, ny) => ramp(ROCK, 0.6 - (nx + ny) * 0.35, px, py));
  p.rect(10, 1, 1, 18, COL.barkDeep);
  p.set(10, 0, COL.rockLight);
  // Cream flag with the black mark, rippling a pixel at the far edge.
  const CREAM = "#ebe5d9";
  const fx = 11;
  const fy = 2;
  const fw = 13;
  const fh = 12;
  for (let y = 0; y < fh; y++) for (let x = 0; x < fw; x++) p.set(fx + x, fy + y + (x > 8 ? (frame ? 1 : 0) : 0), x === fw - 1 && y % 3 === 1 ? "#d8d0bf" : CREAM);
  const mark = new Px(9, 10);
  rialoMark(mark, 0, 0, 9, 10, "#151515");
  for (let y = 0; y < mark.h; y++) for (let x = 0; x < mark.w; x++) if (mark.get(x, y)) p.set(fx + 2 + x, fy + 1 + y + (fx + 2 + x - fx > 8 ? (frame ? 1 : 0) : 0), "#151515");
  return p.outline();
}

/* ------------------------------------------------------------ held tools */

/**
 * Tools as the castaway holds them: drawn pointing up, the grip at the bottom centre, about
 * three quarters of the character's height, so they read clearly in the hand.
 */
function heldTool(kind: "stone_axe" | "steel_axe" | "pickaxe" | "fishing_spear" | "shovel") {
  const long = kind === "fishing_spear";
  const H = long ? 24 : 17;
  const p = new Px(13, H);
  const cx = 6;
  // Handle with a lit edge and a grip wrap near the bottom.
  for (let y = long ? 4 : 3; y < H; y++) {
    p.set(cx, y, COL.wood);
    p.set(cx + 1, y, COL.barkLight);
  }
  for (let y = H - 5; y < H - 2; y++) {
    p.set(cx, y, y % 2 ? COL.rope : COL.ropeDark);
    p.set(cx + 1, y, y % 2 ? COL.ropeDark : COL.rope);
  }
  switch (kind) {
    case "stone_axe":
      p.ellipse(3.5, 4, 3.6, 2.8, (x, y, nx, ny) => ramp(ROCK, 0.55 - (nx + ny) * 0.35, x, y));
      p.set(0, 4, COL.rockTip);
      p.set(0, 3, COL.rockLight);
      for (let y = 3; y < 6; y++) p.set(cx, y, COL.rope);
      break;
    case "steel_axe":
      for (let y = 1; y < 8; y++) {
        const w = 5 - Math.abs(y - 4) * 0.6;
        for (let x = Math.round(cx - w); x < cx; x++) p.set(x, y, x <= cx - w + 1 ? COL.white : y < 4 ? COL.rockTip : COL.rockLight);
      }
      p.rect(cx, 2, 2, 5, COL.rockDark);
      break;
    case "pickaxe":
      for (let x = 0; x < 13; x++) {
        const y = 3 + Math.round(((x - 6) / 6) ** 2 * 3);
        p.set(x, y, x < 2 || x > 10 ? COL.rockTip : COL.rockLight);
        p.set(x, y + 1, COL.rockDark);
      }
      p.rect(cx - 1, 2, 3, 3, COL.rock);
      break;
    case "fishing_spear":
      // Flint tip with a barb, lashed to a long shaft.
      p.set(cx, 0, COL.rockTip);
      p.rect(cx - 1, 1, 3, 2, COL.rockLight);
      p.set(cx - 2, 3, COL.rock);
      p.set(cx + 2, 3, COL.rock);
      p.rect(cx, 3, 2, 1, COL.rockDark);
      for (let y = 4; y < 7; y++) p.set(cx, y, COL.rope);
      break;
    case "shovel":
      for (let y = 0; y < 7; y++) {
        const w = y < 5 ? 3 : 2 - (y - 5);
        for (let x = cx - w; x <= cx + w + 1; x++) p.set(x, y, x <= cx - w ? COL.rockTip : y > 4 ? COL.rockDark : COL.rock);
      }
      p.rect(cx - 2, 15, 6, 1, COL.barkDeep);
      break;
  }
  return p.outline();
}

/** Every world sprite as a named canvas. */
export function buildSprites(): Record<string, HTMLCanvasElement> {
  const out: Record<string, HTMLCanvasElement> = {};
  const bufs: Record<string, Px> = {};
  const add = (k: string, p: Px) => {
    bufs[k] = p;
    out[k] = p.canvas();
  };
  for (let v = 0; v < 3; v++) for (let f = 0; f < 3; f++) add(`palm_${v}_${f}`, palm(101 + v * 17, (f / 3) * Math.PI * 2));
  add("palm", palm(101, 0));
  add("palm_stump", palmStump());
  for (let v = 0; v < 3; v++) {
    add(`bush_${v}`, bush(51 + v * 7, true));
    add(`bush_bare_${v}`, bush(51 + v * 7, false));
  }
  add("bush", bush(51, true));
  for (let v = 0; v < 3; v++) {
    add(`rock_${v}`, rockShape(201 + v * 13, 15 + v, 11 + (v % 2), false));
    add(`ore_${v}`, rockShape(301 + v * 13, 16, 12, true));
  }
  add("rock", rockShape(201, 15, 11, false));
  add("ore", rockShape(301, 16, 12, true));
  for (let v = 0; v < 2; v++) add(`driftwood_${v}`, v ? driftwood(5).flipX() : driftwood(3));
  add("driftwood", driftwood(3));
  add("crate", crate(1));
  add("crate_open", crate(1, true));
  for (let f = 0; f < 2; f++) add(`spring_${f}`, spring(f));
  add("spring", spring(0));
  for (let f = 0; f < 4; f++) add(`campfire_${f}`, campfire(f));
  add("beacon_unlit", beacon(false, 0));
  for (let f = 0; f < 4; f++) add(`beacon_lit_${f}`, beacon(true, f));
  add("beacon_lit", beacon(true, 0));
  add("raft", raft());
  add("sailboat", sailboat());
  add("outrigger", outrigger());
  for (let f = 0; f < 2; f++) add(`trader_${f}`, trader(f));
  add("trader", trader(0));
  for (const dir of ["down", "up", "side"] as const) {
    for (let f = 0; f < 6; f++) add(`player_${dir}_${f}`, character(dir, f, CASTAWAY));
  }
  for (let f = 0; f < 2; f++) {
    add(`crab_${f}`, crab(f));
    add(`crab_angry_${f}`, crab(f, true));
    add(`gull_${f}`, gull(f));
    add(`fish_${f}`, fish(f));
    add(`marker_${f}`, marker(f));
  }
  add("gull", gull(0));
  add("dig_spot", digSpot());
  add("icon_rain", rainCloud());
  for (let f = 0; f < 2; f++) add(`cairn_${f}`, cairn(f));
  add("signpost", signpost());
  for (const [k, px] of Object.entries(buildRoomSprites())) add(k, px);
  for (const t of ["stone_axe", "steel_axe", "pickaxe", "fishing_spear", "shovel"] as const) add(`tool_${t}`, heldTool(t));
  for (let f = 0; f < 4; f++) add(`gem_${f}`, gem(f));
  add("chest", chest());
  for (const w of [8, 12, 18, 26]) out[`shadow_${w}`] = shadow(w).canvas();
  add("hut", hut(false));
  add("hut_lit", hut(true));
  for (let v = 0; v < 3; v++) {
    add(`fern_${v}`, fern(401 + v));
    add(`pebbles_${v}`, pebbles(451 + v));
    for (let f = 0; f < 2; f++) {
      add(`tallgrass_${v}_${f}`, tallgrass(f, 501 + v));
      add(`beachgrass_${v}_${f}`, tallgrass(f, 551 + v, true));
    }
  }
  // Cast shadows for everything that stands up.
  for (const k of Object.keys(bufs)) {
    if (!/^(palm_|bush|rock_|ore_|crate|beacon_unlit|beacon_lit_0|hut$|spring_0|player_|cairn_0|signpost|outcrop|bed|table|shelf)/.test(k)) continue;
    const { shadow: sh, gap } = castShadow(bufs[k]);
    out[`${k}_sh`] = sh.canvas();
    SHADOW_GAP[k] = gap;
  }
  add("chip_wood", dot(COL.woodLight));
  add("chip_stone", dot(COL.rockLight));
  add("chip_leaf", dot(COL.leafLight, 2, 1));
  add("chip_berry", dot(COL.berry));
  add("spark", dot(COL.flame, 1, 1));
  add("drop", dot(COL.lagoonLight, 1, 4));
  add("splash", dot(COL.foam));
  add("firefly", dot(COL.flowerY, 1, 1));
  add("step", dot(COL.wetSand, 2, 1));
  add("sand_puff", dot(COL.sandLight));
  out.light_48 = lightPool(48);
  out.light_80 = lightPool(80);
  out.light_24 = lightPool(24);
  return out;
}
