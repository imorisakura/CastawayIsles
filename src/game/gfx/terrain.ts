import { COL, bayer, hash, makeNoise, pixelsToCanvas, ramp } from "./core";
import { LEVEL, MAP_H, MAP_W, T, TILE, heightField, type Island } from "../world";

export const WATER_FRAMES = 8;

const enum K {
  Water,
  Wet,
  Sand,
  Grass,
  Jungle,
  Rock,
}

type RGB = [number, number, number];
const rgbOf = (hex: string): RGB => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const toHex = ([r, g, b]: RGB) => `#${((1 << 24) | (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b)).toString(16).slice(1)}`;
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const shade = (c: RGB, k: number): RGB => [c[0] * k, c[1] * k, c[2] * k];

const WATER = [COL.lagoonLight, COL.lagoon, COL.shallow, COL.mid, COL.deep, COL.abyss].map(rgbOf);
const SAND = [COL.sandDark, COL.sand, COL.sandLight];
const GRASS = [COL.grassDeep, COL.grassDark, COL.grass, COL.grassLight];
const DRY = ["#4f6b2e", "#6b8a3a", "#8ea64a", "#aebf62"];
const JUNGLE = [COL.jungleDeep, COL.jungle, COL.jungleLight, COL.grassDark];
const BOTTOM = rgbOf("#d8c08c");
/** Warm volcanic rock for the mountains. */
const MOUNT = ["#2f2a27", "#4a423c", "#6a5f55", "#8f8273", "#b5a792", "#d6cab4"];

/** Picks a stepped water colour from a continuous depth, with ordered dithering between steps. */
function water(t: number, x: number, y: number) {
  const f = Math.max(0, Math.min(0.999, t)) * (WATER.length - 1);
  const i = Math.floor(f);
  const frac = f - i;
  // Blend inside a step, then dither the last part so bands still read as pixel art.
  const a = WATER[i];
  const b = WATER[Math.min(WATER.length - 1, i + 1)];
  return frac > 0.65 + bayer(x, y) * 0.35 ? b : mix(a, b, Math.min(1, frac * 0.9));
}

/** Foliage clumps lit from the top left: -1 shadow to 1 highlight. */
function clump(px: number, py: number, size: number, seed: number) {
  const cx = Math.floor(px / size);
  const cy = Math.floor(py / size);
  let best = 1e9;
  let bx = 0;
  let by = 0;
  for (let j = -1; j <= 1; j++) {
    for (let i = -1; i <= 1; i++) {
      const ox = (cx + i) * size + hash(cx + i, cy + j, seed) * size;
      const oy = (cy + j) * size + hash(cx + i, cy + j, seed + 1) * size;
      const d = (px - ox) ** 2 + (py - oy) ** 2;
      if (d < best) {
        best = d;
        bx = px - ox;
        by = py - oy;
      }
    }
  }
  const r = Math.sqrt(best) / (size * 0.75);
  if (r > 0.95) return -1;
  return Math.max(-1, Math.min(1, (-(bx + by) / (size * 0.9)) * 1.2 + (r < 0.35 ? 0.2 : 0)));
}

/** Distance from a point to a polyline segment. */
function segDist(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax;
  const dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(px - ax - dx * t, py - ay - dy * t);
}

export interface IslandArt {
  ground: HTMLCanvasElement;
  frames: HTMLCanvasElement[];
  width: number;
  height: number;
}

const pause = () => new Promise((r) => setTimeout(r, 0));

/**
 * Paints one island in stages so the page stays responsive: a static ground layer (sea depth
 * over a sandy bottom, wet sand, rippled beach, grass with dry and lush patches, jungle canopy,
 * worn paths, contact shadows, small details, the dock) and WATER_FRAMES layers of surf,
 * incoming wave lines, shimmer and glints.
 */
export async function paintIsland(island: Island, onProgress?: (p: number) => void): Promise<IslandArt> {
  const W = MAP_W * TILE;
  const H = MAP_H * TILE;
  const { height, jungle, noise, mount } = heightField(island.def);
  const hs = new Float32Array(W * H);
  const ms = island.def.mountain ? new Float32Array(W * H) : null;
  const kind = new Uint8Array(W * H);
  const toTile = (p: number) => (p - 7.5) / TILE;

  for (let py = 0; py < H; py++) {
    for (let px = 0; px < W; px++) {
      const fx = toTile(px);
      const fy = toTile(py);
      const h = height(fx, fy);
      const i = py * W + px;
      hs[i] = h;
      const edge = h + (noise(fx * 1.7 + 9, fy * 1.7) - 0.5) * 0.03;
      const mv = ms ? mount(fx, fy) : 0;
      if (ms) ms[i] = mv;
      if (ms && h >= LEVEL.grass && mv > LEVEL.rock + (noise(fx * 2.3 + 50, fy * 2.3) - 0.5) * 0.08) kind[i] = K.Rock;
      else if (h < LEVEL.shore) kind[i] = K.Water;
      else if (h < LEVEL.shore + 0.022) kind[i] = K.Wet;
      else if (edge < LEVEL.grass) kind[i] = K.Sand;
      else if (h > LEVEL.jungle && jungle(fx, fy)) kind[i] = K.Jungle;
      else kind[i] = K.Grass;
    }
    if (py % 96 === 0) {
      onProgress?.((py / H) * 0.35);
      await pause();
    }
  }
  const k = (x: number, y: number) => (x < 0 || y < 0 || x >= W || y >= H ? K.Water : kind[y * W + x]);
  const land = (c: number) => c === K.Grass || c === K.Jungle || c === K.Rock;
  const msAt = (x: number, y: number) => (ms ? ms[Math.max(0, Math.min(H - 1, y)) * W + Math.max(0, Math.min(W - 1, x))] : 0);
  const hAt = (x: number, y: number) => hs[Math.max(0, Math.min(H - 1, y)) * W + Math.max(0, Math.min(W - 1, x))];
  // Light from the top left, from the height slope.
  const light = (px: number, py: number) => (hAt(px - 6, py - 6) - hAt(px + 6, py + 6)) * 4;

  // Contact shadows: darker ground right around everything that stands on it.
  const ao = new Float32Array(W * H);
  const blot = (cx: number, cy: number, rx: number, ry: number, k0: number) => {
    for (let y = Math.floor(cy - ry); y <= cy + ry; y++) {
      for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
        if (x < 0 || y < 0 || x >= W || y >= H) continue;
        const d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
        if (d < 1) ao[y * W + x] = Math.max(ao[y * W + x], k0 * (1 - d));
      }
    }
  };
  for (const n of island.nodes) {
    const big = n.kind === "palm" || n.kind === "beacon";
    blot(n.x * TILE + 9, n.y * TILE + 14, big ? 9 : 10, big ? 4 : 5, n.kind === "driftwood" ? 0.2 : 0.32);
  }
  blot(island.hut.x * TILE + 9, island.hut.y * TILE + 15, 30, 9, 0.38);
  // Shadow cast at the foot of mountain cliffs.
  if (ms) {
    for (let py = 1; py < H; py++) {
      for (let px = 0; px < W; px++) {
        const i = py * W + px;
        if (kind[i] === K.Rock || kind[i] === K.Water) continue;
        for (let d = 1; d <= 6; d++) {
          if (py - d >= 0 && kind[i - d * W] === K.Rock) {
            ao[i] = Math.max(ao[i], 0.45 * (1 - (d - 1) / 6));
            break;
          }
        }
      }
    }
  }

  // Worn paths in pixel space.
  const segs: [number, number, number, number][] = [];
  for (const path of island.paths) {
    for (let i = 0; i < path.length - 1; i++) segs.push([path[i].x * TILE + 8, path[i].y * TILE + 8, path[i + 1].x * TILE + 8, path[i + 1].y * TILE + 8]);
  }
  const pathAt = (px: number, py: number) => {
    let d = 1e9;
    for (const [ax, ay, bx, by] of segs) d = Math.min(d, segDist(px, py, ax, ay, bx, by));
    return d - (noise(px / 9 + 70, py / 9) - 0.5) * 5;
  };

  // The mountain trail: segments between consecutive trail tiles, plus the summit lookout.
  const tsegs: [number, number, number, number][] = [];
  for (let i = 0; i < island.trail.length - 1; i++) {
    const a = island.trail[i];
    const b = island.trail[i + 1];
    if (Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1) tsegs.push([a.x * TILE + 8, a.y * TILE + 8, b.x * TILE + 8, b.y * TILE + 8]);
  }
  const trailAt = (px: number, py: number) => {
    let d = 1e9;
    let vertical = false;
    for (const [ax, ay, bx, by] of tsegs) {
      const dd = segDist(px, py, ax, ay, bx, by);
      if (dd < d) {
        d = dd;
        vertical = ax === bx;
      }
    }
    if (island.summit) d = Math.min(d, Math.hypot(px - (island.summit.x * TILE + 8), py - (island.summit.y * TILE + 8)) - 12);
    return { d, vertical };
  };
  const GRAVEL = ["#5b4a3a", "#7a6550", "#9a8268", "#b9a184", "#d3bf9f"];

  const cols: (RGB | string)[] = new Array(W * H);
  for (let py = 0; py < H; py++) {
    for (let px = 0; px < W; px++) {
      const i = py * W + px;
      const h = hs[i];
      const c = kind[i];
      const fx = toTile(px);
      const fy = toTile(py);
      let col: RGB | string;
      if (c === K.Water) {
        const depth = (LEVEL.shore - h) / 0.32;
        let t = Math.max(0, Math.min(1, depth));
        if (t > 0.55) t -= (Math.sin(fx * 0.55 + fy * 0.25 + noise(fx * 0.3, fy * 0.3) * 5) * 0.5 + 0.5) * 0.1 * (t - 0.55) * 2.2;
        let w = water(t * t * 0.6 + t * 0.4, px, py);
        // Sandy bottom showing through the shallows, with ripple marks.
        if (t < 0.4) {
          const ripple = Math.sin(fx * 2.6 + fy * 1.3 + noise(fx * 0.8, fy * 0.8) * 6) > 0.72 ? 1.08 : 1;
          const see = (1 - t / 0.4) ** 1.6 * 0.72;
          w = mix(w, shade(BOTTOM, ripple), see * (0.85 + bayer(px, py) * 0.15));
        }
        col = w;
      } else if (c === K.Wet) {
        const t = (h - LEVEL.shore) / 0.022;
        col = t > 0.55 + bayer(px, py) * 0.45 ? COL.sandDark : COL.wetSand;
      } else if (c === K.Sand) {
        const v = noise(fx * 0.9 + 100, fy * 0.9) - 0.5;
        // Wind ripples across the beach.
        const rip = Math.sin(fx * 4.2 + fy * 1.1 + noise(fx * 0.5 + 3, fy * 0.5) * 7);
        col = ramp(SAND, 0.58 + v * 0.8 + light(px, py) * 0.5 + (rip > 0.85 ? -0.22 : rip < -0.9 ? 0.12 : 0), px, py);
        if (land(k(px, py - 1))) col = COL.wetSand;
        else if (land(k(px, py - 2)) && bayer(px, py) < 0.5) col = COL.sandDark;
        const r = hash(px, py, 3);
        if (r < 0.01) col = COL.sandDark;
        else if (r > 0.995) col = COL.shell;
      } else if (c === K.Rock && tsegs.length && trailAt(px, py).d < 6.5) {
        // Trail cut into the rock: packed gravel, stone edging, steps where it climbs.
        const { d, vertical } = trailAt(px, py);
        if (d > 4.5) col = ramp(GRAVEL, d > 5.5 ? 0.15 : 0.55 + (hash(px, py, 61) - 0.5) * 0.4, px, py);
        else {
          let t = 0.62 + (noise(px / 3, py / 3 + 40) - 0.5) * 0.35 + (hash(px, py, 63) < 0.08 ? 0.2 : 0);
          if (vertical && py % 6 === 0) t -= 0.35;
          if (vertical && py % 6 === 1) t += 0.15;
          col = ramp(GRAVEL, t, px, py);
        }
      } else if (c === K.Rock) {
        // How far down to the foot of the rock: a cliff face if close.
        let face = 0;
        for (let d = 1; d <= 9; d++) {
          if (k(px, py + d) !== K.Rock) {
            face = d;
            break;
          }
        }
        // Faces that rise toward the lower right face the sun in the upper left.
        const lt = (msAt(px + 4, py + 4) - msAt(px - 4, py - 4)) * 9;
        if (face) {
          // Sheer face: vertical streaks, darker toward the foot.
          const streak = hash(px, 0, 41) < 0.3 ? -0.1 : hash(px, 0, 43) < 0.2 ? 0.08 : 0;
          col = ramp(MOUNT, 0.34 - (1 - face / 9) * 0.2 + streak + (py % 4 === 0 ? -0.04 : 0), px, py);
        } else {
          const b = ms ? ms[i] : 0;
          const strata = Math.sin(b * 36 + noise(fx * 0.6, fy * 0.6) * 3) > 0.78 ? -0.14 : 0;
          const crev = Math.abs(noise(fx * 1.4 + 300, fy * 1.4) - 0.5) < 0.025 ? -0.28 : 0;
          const grain = (noise(fx * 3.1 + 7, fy * 3.1) - 0.5) * 0.28;
          const t = 0.4 + Math.max(-0.45, Math.min(0.45, lt)) + (b - 0.6) * 0.22 + strata + crev + grain + (hash(px, py, 47) - 0.5) * 0.1;
          col = ramp(MOUNT, t, px, py);
          // Scrub clinging to sunny ledges: small dithered patches.
          const moss = noise(fx * 1.6 + 80, fy * 1.6) - 0.7;
          if (lt > 0.08 && b < 0.9 && moss > bayer(px, py) * 0.07) col = ramp([COL.leafDeep, COL.leafDark, COL.leaf], 0.35 + lt * 0.8 + (hash(px, py, 49) - 0.5) * 0.4, px, py);
          if (k(px, py - 1) !== K.Rock) col = MOUNT[5];
        }
      } else {
        const v = noise(fx * 0.7 + 50, fy * 0.7) - 0.5;
        const jg = c === K.Jungle;
        const leaf = clump(px, py, jg ? 7 : 5, jg ? 21 : 13);
        const t = 0.5 + v * 0.45 + light(px, py) * 0.7 + leaf * (jg ? 0.28 : 0.14);
        // Sun-dried patches on open grass.
        const dryness = jg ? 0 : noise(fx * 0.22 + 130, fy * 0.22);
        col = ramp(jg ? JUNGLE : dryness > 0.66 + bayer(px, py) * 0.08 ? DRY : GRASS, t, px, py);
        const r = hash(px, py, 7);
        if (r < 0.05) col = jg ? COL.jungleLight : dryness > 0.66 ? DRY[3] : COL.grassLight;
        else if (r < 0.07) col = jg ? COL.jungleDeep : COL.grassDark;
        const below = k(px, py + 1);
        if (!land(below)) col = jg ? COL.jungleDeep : COL.grassDeep;
        else if (!land(k(px, py + 2))) col = jg ? COL.jungle : COL.grassDark;
        else if (!land(k(px, py - 1))) col = COL.grassTip;
      }
      // Paths: packed dirt with ragged edges.
      if (c >= K.Sand && segs.length) {
        const d = pathAt(px, py);
        if (d < 4.5 || (d < 6.5 && bayer(px, py) < (6.5 - d) / 2)) {
          const t = 0.45 + (noise(px / 4, py / 4 + 9) - 0.5) * 0.6 + (hash(px, py, 21) < 0.06 ? 0.3 : 0);
          col = ramp(c === K.Sand ? [COL.wetSand, COL.sandDark, COL.sand] : ["#6e5434", "#8a6a42", "#a6865a"], t, px, py);
        }
      }
      if (ao[i] > 0 && c !== K.Water) {
        const rgb = typeof col === "string" ? rgbOf(col) : col;
        col = shade(rgb, 1 - ao[i] * (0.75 + bayer(px, py) * 0.25));
      }
      cols[i] = col;
    }
    if (py % 64 === 0) {
      onProgress?.(0.35 + (py / H) * 0.4);
      await pause();
    }
  }

  // Small details, kept clear of nodes and the hut.
  const busy = new Set(island.nodes.map((n) => `${n.x},${n.y}`));
  for (let oy = -2; oy <= 2; oy++) for (let ox = -2; ox <= 2; ox++) busy.add(`${island.hut.x + ox},${island.hut.y + oy}`);
  const put = (x: number, y: number, col: string) => {
    if (x >= 0 && y >= 0 && x < W && y < H) cols[y * W + x] = col;
  };
  const free = (x: number, y: number) => !busy.has(`${Math.floor(x / TILE)},${Math.floor(y / TILE)}`);
  let seed = island.def.seed * 31 + 5;
  const r = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  for (let n = 0; n < 2600; n++) {
    const x = Math.floor(r() * W);
    const y = Math.floor(r() * H);
    if (!free(x, y) || pathAt(x, y) < 7) continue;
    const c = k(x, y);
    const pick = r();
    if (c === K.Grass && k(x, y + 2) === K.Grass) {
      if (pick < 0.4) {
        const fc = [COL.flowerY, COL.flowerW, COL.flowerP, COL.coral][Math.floor(r() * 4)];
        put(x, y, fc);
        put(x, y + 1, COL.grassDark);
        if (r() < 0.5) put(x + 1, y - 1, fc);
      } else {
        put(x, y, COL.grassTip);
        put(x - 1, y + 1, COL.grassLight);
        put(x + 1, y + 1, COL.grassLight);
        put(x, y + 1, COL.grassDark);
      }
    } else if (c === K.Sand) {
      if (pick < 0.08) {
        for (const [ox, oy] of [
          [0, 0],
          [-1, 0],
          [1, 0],
          [0, -1],
          [-1, 1],
          [1, 1],
        ])
          put(x + ox, y + oy, COL.coral);
      } else if (pick < 0.45) {
        put(x, y, COL.shell);
        put(x + 1, y, COL.flowerW);
        put(x, y + 1, COL.sandDark);
      }
    } else if (c === K.Water && hs[y * W + x] > LEVEL.shore - 0.05 && pick < 0.25) {
      // Pebbles and weed on the sea floor near shore
      put(x, y, toHex(shade(BOTTOM, 0.78)));
    }
  }

  // The cave mouth at the foot of the mountain.
  if (island.cave) {
    const cx = island.cave.x * TILE + 8;
    const cy = island.cave.y * TILE + 15;
    for (let y = cy - 16; y <= cy; y++) {
      for (let x = cx - 10; x <= cx + 10; x++) {
        const nx = (x - cx) / 9;
        const ny = (y - cy) / 15;
        const d = nx * nx + ny * ny;
        if (y > cy || d > 1.35) continue;
        if (d > 1) put(x, y, d > 1.2 ? MOUNT[1] : MOUNT[0]);
        else put(x, y, d < 0.35 ? "#07090d" : d < 0.7 ? "#0f1218" : COL.ink);
      }
    }
    for (let x = cx - 8; x <= cx + 8; x += 3) put(x, cy - 13 + (x % 2), MOUNT[3]);
  }

  // The dock: planks on posts, with its shadow on the water.
  for (let ty = 0; ty < MAP_H; ty++) {
    for (let tx = 0; tx < MAP_W; tx++) {
      if (island.tiles[ty][tx] !== T.Dock) continue;
      const x0 = tx * TILE + 2;
      const y0 = ty * TILE;
      for (let y = 0; y < TILE; y++) {
        for (let x = 0; x < 13; x++) {
          const i = (y0 + y + 3) * W + x0 + x + 3;
          if (i < cols.length) cols[i] = shade(typeof cols[i] === "string" ? rgbOf(cols[i] as string) : (cols[i] as RGB), 0.62);
        }
      }
      for (let y = 0; y < TILE; y++) {
        const plank = y % 4;
        for (let x = 0; x < 12; x++) {
          let c = plank === 3 ? COL.barkDeep : x === 0 || x === 11 ? COL.bark : plank === 0 ? COL.woodLight : COL.wood;
          if (plank !== 3 && hash(x0 + x, y0 + y, 11) < 0.12) c = COL.barkLight;
          put(x0 + x, y0 + y, c);
        }
      }
      if (ty % 2 === 0) for (const ox of [0, 11]) for (const oy of [6, 7]) put(x0 + ox, y0 + oy, COL.ink);
    }
  }
  const d = island.dockEnd;
  for (const ox of [-1, 12]) for (let y = 0; y < 4; y++) put(d.x * TILE + 2 + ox, (d.y + 1) * TILE + y - 1, y === 3 ? COL.foam : COL.barkDeep);

  const ground = pixelsToCanvas(W, H, (set) => {
    for (let i = 0; i < cols.length; i++) {
      const c = cols[i];
      set(i, typeof c === "string" ? c : toHex(c));
    }
  });
  onProgress?.(0.8);
  await pause();

  // Moving water, only where it is needed: near the shore, plus glints out at sea.
  const dock = new Set<number>();
  for (let ty = 0; ty < MAP_H; ty++) for (let tx = 0; tx < MAP_W; tx++) if (island.tiles[ty][tx] === T.Dock) dock.add(ty * MAP_W + tx);
  const near: number[] = [];
  const open: number[] = [];
  for (let i = 0; i < hs.length; i++) {
    if (kind[i] !== K.Water) continue;
    const px = i % W;
    const py = (i / W) | 0;
    if (dock.has(Math.floor(py / TILE) * MAP_W + Math.floor(px / TILE))) continue;
    if (LEVEL.shore - hs[i] < 0.13) near.push(i);
    else open.push(i);
  }
  // Distance (px, up to 6) from each near-shore water pixel to dry land, for an even surf line.
  const coast = new Uint8Array(near.length);
  for (let n = 0; n < near.length; n++) {
    const i = near[n];
    const px = i % W;
    const py = (i / W) | 0;
    let best = 7;
    for (let dy = -6; dy <= 6 && best > 1; dy++) {
      for (let dx = -6; dx <= 6; dx++) {
        const d = Math.max(Math.abs(dx), Math.abs(dy));
        if (d >= best) continue;
        if (k(px + dx, py + dy) !== K.Water) best = d;
      }
    }
    coast[n] = best;
  }
  const frames: HTMLCanvasElement[] = [];
  for (let f = 0; f < WATER_FRAMES; f++) {
    const phase = (f / WATER_FRAMES) * Math.PI * 2;
    frames.push(
      pixelsToCanvas(W, H, (set) => {
        for (let n = 0; n < near.length; n++) {
          const i = near[n];
          const px = i % W;
          const py = (i / W) | 0;
          const depth = LEVEL.shore - hs[i];
          const fx = toTile(px);
          const fy = toTile(py);
          const dist = coast[n];
          if (dist <= 6) {
            // Surf: a band that runs up and slides back, 1 to 4 px from the waterline.
            const reach = 1 + 3 * (0.5 + 0.5 * Math.sin(phase + noise(fx * 0.8 + 3, fy * 0.8) * 6.28));
            if (dist <= reach) {
              set(i, dist <= reach - 1.5 ? COL.white : COL.foam, dist <= reach - 1.5 ? 255 : 220);
              continue;
            }
            if (dist <= reach + 1.5 && bayer(px, py) < 0.5) {
              set(i, COL.lagoonLight, 160);
              continue;
            }
          }
          const wave = 0.12 - (f / WATER_FRAMES) * 0.08;
          if (Math.abs(depth - wave) < 0.003 && noise(fx * 0.6 + 20, fy * 0.6) > 0.55) {
            set(i, COL.lagoonLight, 80 + (f / WATER_FRAMES) * 110);
            continue;
          }
          if (depth < 0.07) {
            const cst = Math.abs(noise(fx * 2.1 + f * 0.12, fy * 2.1 - f * 0.08) - 0.5);
            if (cst < 0.011) set(i, COL.white, 55);
          }
        }
        // Glints out at sea: short dashes that drift between frames.
        for (let g = 0; g < open.length * 0.0035; g++) {
          const i = open[Math.floor(hash(g, f >> 1, 77) * open.length)];
          const deepSea = LEVEL.shore - hs[i] > 0.2;
          for (let dx = 0; dx < 3; dx++) {
            const j = i + dx + Math.floor(f * 0.75);
            if (j < hs.length && kind[j] === K.Water) set(j, deepSea ? COL.mid : COL.lagoonLight, deepSea ? 255 : 200);
          }
        }
      }),
    );
    if (f % 2 === 1) {
      onProgress?.(0.8 + (f / WATER_FRAMES) * 0.2);
      await pause();
    }
  }
  onProgress?.(1);
  return { ground, frames, width: W, height: H };
}

/** A small top-down thumbnail of an island for the landing page and the sea chart. */
export function paintThumbnail(island: Island, scale = 4) {
  const W = Math.floor((MAP_W * TILE) / scale);
  const H = Math.floor((MAP_H * TILE) / scale);
  const { height, jungle, noise, mount } = heightField(island.def);
  return pixelsToCanvas(W, H, (set) => {
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const fx = (x * scale - 7.5) / TILE;
        const fy = (y * scale - 7.5) / TILE;
        const h = height(fx, fy);
        let col: string;
        if (h < LEVEL.shore) {
          const t = Math.max(0, Math.min(1, (LEVEL.shore - h) / 0.32));
          col = h > LEVEL.shore - 0.012 ? COL.foam : toHex(t < 0.4 ? mix(water(t, x, y), BOTTOM, (1 - t / 0.4) * 0.6) : water(t * t * 0.6 + t * 0.4, x, y));
        } else if (h < LEVEL.grass + (noise(fx * 1.7 + 9, fy * 1.7) - 0.5) * 0.03) col = ramp(SAND, 0.6 + (noise(fx + 100, fy) - 0.5), x, y);
        else col = ramp(h > LEVEL.jungle && jungle(fx, fy) ? JUNGLE : GRASS, 0.5 + (noise(fx * 0.7 + 50, fy * 0.7) - 0.5) * 0.8, x, y);
        const mv = mount(fx, fy);
        if (mv > LEVEL.rock && h >= LEVEL.grass) col = ramp(MOUNT, 0.45 + (mv - 0.5) * 0.5 + ((x + y) % 5 === 0 ? -0.15 : 0), x, y);
        set(y * W + x, col);
      }
    }
    for (const n of island.nodes) {
      if (n.kind !== "palm") continue;
      const x = Math.floor((n.x * TILE + 8) / scale);
      const y = Math.floor((n.y * TILE + 4) / scale);
      if (x > 0 && y > 0 && x < W - 1 && y < H) {
        set(y * W + x, COL.leafLight);
        set(y * W + x - 1, COL.leafDark);
        set(y * W + x + 1, COL.leaf);
      }
    }
    const hx = Math.floor((island.hut.x * TILE + 8) / scale);
    const hy = Math.floor((island.hut.y * TILE) / scale);
    for (let oy = -2; oy <= 0; oy++) for (let ox = -3; ox <= 3; ox++) if (hx + ox > 0 && hy + oy > 0) set((hy + oy) * W + hx + ox, oy === -2 ? COL.sandLight : COL.sandDark);
  });
}

/** A seamless 128x128 tile of open sea for the crossing, one per frame. */
export function paintSeaTile(frame: number) {
  const S = 128;
  return pixelsToCanvas(S, S, (set) => {
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const a = Math.sin(((x / S) * 2 + (y / S) * 1) * Math.PI * 2 + frame * 0.4) * 0.5 + 0.5;
        const b = Math.sin(((x / S) * -1 + (y / S) * 3) * Math.PI * 2) * 0.5 + 0.5;
        let col = ramp([COL.abyss, COL.deep, COL.mid], 0.25 + a * 0.35 + b * 0.15, x, y);
        const gx = (x - frame * 2 + S) % S;
        if (hash(gx >> 2, y, frame >> 1) < 0.006 && (gx & 3) < 3) col = a > 0.6 ? COL.lagoonLight : COL.shallow;
        set(y * S + x, col);
      }
    }
  });
}

/** Seamless 1024x1024 cloud shadows (drawn at 2x): broad dithered blobs that drift by day. */
export function paintClouds() {
  const S = 1024;
  const a = makeNoise(907);
  const b = makeNoise(911);
  return pixelsToCanvas(S, S, (set) => {
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const v = a(x / 16, y / 16) * 0.75 + b(x / 8, y / 8) * 0.25;
        // A soft rim: dithered for a few steps before the solid core.
        if (v > 0.6 + bayer(x, y) * 0.05 || (v > 0.56 && bayer(x, y) < (v - 0.56) * 10)) set(y * S + x, COL.night);
      }
    }
  });
}
