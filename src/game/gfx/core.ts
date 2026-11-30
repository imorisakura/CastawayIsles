/**
 * Pixel toolkit for the procedural art. Everything is drawn into a small pixel buffer with colours
 * from COL (material ramps of the islands: sea, sand, grass, wood, rock...), then turned into a
 * canvas. Gradients are always stepped or ordered-dithered, never smooth (DESIGN.md).
 */

const RAW = {
  ink: "#121620",
  night: "#0a1430",

  abyss: "#0d2a4a",
  deep: "#14406b",
  mid: "#1d5f93",
  shallow: "#2a86b8",
  lagoon: "#45b3c9",
  lagoonLight: "#7fd3d8",
  foam: "#e4f7f6",
  white: "#ffffff",

  wetSand: "#b89660",
  sandDark: "#cdaa6c",
  sand: "#e3c788",
  sandLight: "#f0dca6",
  shell: "#fff3da",

  grassDeep: "#244d2b",
  grassDark: "#336b32",
  grass: "#4b8c3a",
  grassLight: "#6eaa45",
  grassTip: "#9bc95a",

  jungleDeep: "#16351f",
  jungle: "#1f4a2a",
  jungleLight: "#2e6236",

  barkDeep: "#3a2414",
  bark: "#5c3a20",
  barkLight: "#86582f",
  wood: "#a7774a",
  woodLight: "#cfa06a",
  bleached: "#d9c7a4",

  leafDeep: "#1d4d25",
  leafDark: "#2c6a2f",
  leaf: "#44933a",
  leafLight: "#74b848",
  leafTip: "#a8d65c",

  rockDeep: "#3a3d47",
  rockDark: "#585c68",
  rock: "#7e838f",
  rockLight: "#a9aeb8",
  rockTip: "#d0d4da",
  rust: "#a5532d",
  ironGlint: "#e08a4f",

  cloth: "#efe6cf",
  clothDark: "#c4b894",
  rope: "#d6b06a",
  ropeDark: "#a8843f",

  sunset: "#f08a3c",
  flame: "#ffd25e",
  flameHot: "#fff2b0",
  ember: "#d9462f",

  coral: "#e0565b",
  berry: "#c22d4c",
  flowerY: "#f4d35e",
  flowerW: "#f6f1e7",
  flowerP: "#e58fb4",

  skin: "#f2bf90",
  skinShadow: "#cc8e60",
  hair: "#4a2c1a",
  hairLight: "#6f4527",
  shirt: "#ece4cf",
  shirtShadow: "#bdb196",
  pants: "#3a6ea5",
  pantsShadow: "#284e78",
  sandal: "#6b4428",

  crab: "#d9482f",
  crabDark: "#9c2e1e",
  crabLight: "#f2795a",

  fishShadow: "#174f78",
} as const;

export const COL: { readonly [K in keyof typeof RAW]: string } = RAW;

export type Colour = string;

const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
/** Ordered-dither threshold for a pixel, in (0, 1). */
export const bayer = (x: number, y: number) => BAYER4[((y & 3) << 2) | (x & 3)];

/** Picks from a colour ramp by t in [0, 1], dithering between neighbouring steps. */
export function ramp(cols: readonly Colour[], t: number, x: number, y: number) {
  const f = Math.max(0, Math.min(0.9999, t)) * (cols.length - 1);
  const i = Math.floor(f);
  return f - i > bayer(x, y) ? cols[Math.min(cols.length - 1, i + 1)] : cols[i];
}

/** Deterministic pseudo-random generator (mulberry32). */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Stateless hash of integer coordinates to [0, 1). */
export function hash(x: number, y: number, s = 0) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Smooth value noise in [0, 1], tiling every 64 units. */
export function makeNoise(seed: number) {
  const r = rng(seed);
  const grid = Float32Array.from({ length: 64 * 64 }, () => r());
  const at = (x: number, y: number) => grid[((y & 63) << 6) | (x & 63)];
  const smooth = (t: number) => t * t * (3 - 2 * t);
  return (x: number, y: number) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const tx = smooth(x - xi);
    const ty = smooth(y - yi);
    const a = at(xi, yi) + (at(xi + 1, yi) - at(xi, yi)) * tx;
    const b = at(xi, yi + 1) + (at(xi + 1, yi + 1) - at(xi, yi + 1)) * tx;
    return a + (b - a) * ty;
  };
}

const rgbCache = new Map<string, [number, number, number]>();
function rgb(hex: string): [number, number, number] {
  let v = rgbCache.get(hex);
  if (!v) {
    const n = parseInt(hex.slice(1), 16);
    v = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    rgbCache.set(hex, v);
  }
  return v;
}

/** A small pixel buffer. Colours are hex strings; null is transparent. */
export class Px {
  readonly d: (Colour | null)[];
  constructor(
    readonly w: number,
    readonly h: number,
  ) {
    this.d = new Array(w * h).fill(null);
  }
  inside(x: number, y: number) {
    return x >= 0 && y >= 0 && x < this.w && y < this.h;
  }
  set(x: number, y: number, c: Colour | null) {
    x = Math.round(x);
    y = Math.round(y);
    if (this.inside(x, y)) this.d[y * this.w + x] = c;
  }
  get(x: number, y: number) {
    return this.inside(x, y) ? this.d[y * this.w + x] : null;
  }
  /** Sets only where something is already drawn (for shading). */
  tint(x: number, y: number, c: Colour) {
    if (this.get(x, y)) this.set(x, y, c);
  }
  rect(x: number, y: number, w: number, h: number, c: Colour) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c);
  }
  ellipse(cx: number, cy: number, rx: number, ry: number, c: Colour | ((x: number, y: number, nx: number, ny: number) => Colour | null)) {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const nx = (x + 0.5 - cx) / rx;
        const ny = (y + 0.5 - cy) / ry;
        if (nx * nx + ny * ny <= 1) {
          const col = typeof c === "string" ? c : c(x, y, nx, ny);
          if (col) this.set(x, y, col);
        }
      }
    }
  }
  line(x0: number, y0: number, x1: number, y1: number, c: Colour) {
    x0 = Math.round(x0);
    y0 = Math.round(y0);
    x1 = Math.round(x1);
    y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0);
    const dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      this.set(x0, y0, c);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) {
        err += dy;
        x0 += sx;
      }
      if (e2 <= dx) {
        err += dx;
        y0 += sy;
      }
    }
  }
  /** Draws a char-map: each character is looked up in keys; "." is skipped. */
  map(rows: string[], keys: Record<string, Colour>, ox = 0, oy = 0) {
    rows.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        const k = row[x];
        if (k !== "." && keys[k]) this.set(ox + x, oy + y, keys[k]);
      }
    });
  }
  /** 1px outline around everything drawn. The bottom edge can use a darker colour for weight. */
  outline(c: Colour = COL.ink) {
    const out: [number, number][] = [];
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        if (this.get(x, y)) continue;
        if (this.get(x - 1, y) || this.get(x + 1, y) || this.get(x, y - 1) || this.get(x, y + 1)) out.push([x, y]);
      }
    }
    for (const [x, y] of out) this.set(x, y, c);
    return this;
  }
  flipX() {
    const p = new Px(this.w, this.h);
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) p.d[y * this.w + (this.w - 1 - x)] = this.d[y * this.w + x];
    return p;
  }
  clone() {
    const p = new Px(this.w, this.h);
    for (let i = 0; i < this.d.length; i++) p.d[i] = this.d[i];
    return p;
  }
  /** Draws another buffer on top at an offset. */
  stamp(src: Px, ox: number, oy: number) {
    for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) {
      const c = src.d[y * src.w + x];
      if (c) this.set(ox + x, oy + y, c);
    }
  }
  canvas(scale = 1, alpha = 1) {
    const c = document.createElement("canvas");
    c.width = this.w * scale;
    c.height = this.h * scale;
    const g = c.getContext("2d")!;
    const img = g.createImageData(this.w, this.h);
    const a = Math.round(alpha * 255);
    for (let i = 0; i < this.d.length; i++) {
      const col = this.d[i];
      if (!col) continue;
      const [r, gg, b] = rgb(col);
      img.data[i * 4] = r;
      img.data[i * 4 + 1] = gg;
      img.data[i * 4 + 2] = b;
      img.data[i * 4 + 3] = a;
    }
    if (scale === 1) {
      g.putImageData(img, 0, 0);
      return c;
    }
    const tmp = document.createElement("canvas");
    tmp.width = this.w;
    tmp.height = this.h;
    tmp.getContext("2d")!.putImageData(img, 0, 0);
    g.imageSmoothingEnabled = false;
    g.drawImage(tmp, 0, 0, c.width, c.height);
    return c;
  }
}

/** Writes a buffer of colours straight into a canvas (used for big terrain layers). */
export function pixelsToCanvas(w: number, h: number, fill: (put: (i: number, hex: string, a?: number) => void) => void) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d")!;
  const img = g.createImageData(w, h);
  fill((i, hex, a = 255) => {
    const [r, gg, b] = rgb(hex);
    img.data[i * 4] = r;
    img.data[i * 4 + 1] = gg;
    img.data[i * 4 + 2] = b;
    img.data[i * 4 + 3] = a;
  });
  g.putImageData(img, 0, 0);
  return c;
}
