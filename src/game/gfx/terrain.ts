import { COL, bayer, hash, pixelsToCanvas, ramp, rng } from "./core";
import { LEVEL, MAP_H, MAP_W, T, TILE, heightField, type Island } from "../world";

export const WATER_FRAMES = 8;

const enum K {
  Water,
  Wet,
  Sand,
  Grass,
  Jungle,
}

const WATER = [COL.lagoon, COL.shallow, COL.mid, COL.deep, COL.abyss];
const SAND = [COL.sandDark, COL.sand, COL.sandLight];
const GRASS = [COL.grassDeep, COL.grassDark, COL.grass, COL.grassLight];
const JUNGLE = [COL.jungleDeep, COL.jungle, COL.jungleLight, COL.grassDark];

/**
 * Foliage clumps: the nearest jittered cell centre gives each pixel a position inside a rounded
 * clump, lit from the top left. Returns -1 (shadow) to 1 (highlight), 0 for flat.
 */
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
  const lit = -(bx + by) / (size * 0.9);
  return Math.max(-1, Math.min(1, lit * 1.2 + (r < 0.35 ? 0.2 : 0)));
}

/**
 * Paints one island: a static ground layer (sea depth, wet sand, beach, grass and jungle with
 * light from the top left, ledges, flowers, shells, the dock) and WATER_FRAMES transparent layers
 * of moving surf, wave lines and shimmer on top of the water.
 */
export function paintIsland(island: Island) {
  const W = MAP_W * TILE;
  const H = MAP_H * TILE;
  const { height, jungle, noise } = heightField(island.def);
  const hs = new Float32Array(W * H);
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
      if (h < LEVEL.shore) kind[i] = K.Water;
      else if (h < LEVEL.shore + 0.022) kind[i] = K.Wet;
      else if (edge < LEVEL.grass) kind[i] = K.Sand;
      else if (h > LEVEL.jungle && jungle(fx, fy)) kind[i] = K.Jungle;
      else kind[i] = K.Grass;
    }
  }
  const k = (x: number, y: number) => (x < 0 || y < 0 || x >= W || y >= H ? K.Water : kind[y * W + x]);
  const land = (c: number) => c === K.Grass || c === K.Jungle;
  // Light from the top left: positive where the ground faces it.
  const light = (px: number, py: number) => {
    const fx = toTile(px);
    const fy = toTile(py);
    return (height(fx - 0.35, fy - 0.35) - height(fx + 0.35, fy + 0.35)) * 4;
  };

  const cols: string[] = new Array(W * H);
  for (let py = 0; py < H; py++) {
    for (let px = 0; px < W; px++) {
      const i = py * W + px;
      const h = hs[i];
      const c = kind[i];
      const fx = toTile(px);
      const fy = toTile(py);
      let col: string;
      if (c === K.Water) {
        let t = Math.max(0, Math.min(1, (LEVEL.shore - h) / 0.3));
        // Open sea: long swell bands so deep water is not one flat colour.
        if (t > 0.6) t -= (Math.sin(fx * 0.55 + fy * 0.25 + noise(fx * 0.3, fy * 0.3) * 5) * 0.5 + 0.5) * 0.12 * (t - 0.6) * 2.5;
        col = ramp(WATER, t * t * 0.7 + t * 0.3, px, py);
        // Sandy bottom showing through right at the shore.
        if (h > LEVEL.shore - 0.012 && bayer(px, py) < 0.5) col = COL.lagoonLight;
      } else if (c === K.Wet) {
        const t = (h - LEVEL.shore) / 0.022;
        col = t > 0.6 + bayer(px, py) * 0.4 ? COL.sandDark : COL.wetSand;
      } else if (c === K.Sand) {
        const v = noise(fx * 0.9 + 100, fy * 0.9) - 0.5;
        col = ramp(SAND, 0.55 + v * 0.9 + light(px, py) * 0.5, px, py);
        // Shadow under a grass ledge.
        if (land(k(px, py - 1)) || land(k(px, py - 2))) col = land(k(px, py - 1)) ? COL.wetSand : bayer(px, py) < 0.5 ? COL.sandDark : col;
        const r = hash(px, py, 3);
        if (r < 0.012) col = COL.sandDark;
        else if (r > 0.994) col = COL.shell;
      } else {
        const v = noise(fx * 0.7 + 50, fy * 0.7) - 0.5;
        const jg = c === K.Jungle;
        const leaf = clump(px, py, jg ? 7 : 5, jg ? 21 : 13);
        const t = 0.5 + v * 0.45 + light(px, py) * 0.7 + leaf * (jg ? 0.28 : 0.14);
        col = ramp(jg ? JUNGLE : GRASS, t, px, py);
        // Blades: a lit tip with a shadow under it.
        const r = hash(px, py, 7);
        if (r < 0.05) col = c === K.Jungle ? COL.jungleLight : COL.grassLight;
        else if (r < 0.07) col = c === K.Jungle ? COL.jungleDeep : COL.grassDark;
        // Ledges: a dark lip facing the beach below, a lit rim above.
        const below = k(px, py + 1);
        if (!land(below)) col = c === K.Jungle ? COL.jungleDeep : COL.grassDeep;
        else if (!land(k(px, py + 2))) col = c === K.Jungle ? COL.jungle : COL.grassDark;
        else if (!land(k(px, py - 1))) col = COL.grassTip;
      }
      cols[i] = col;
    }
  }

  // Ground details, kept clear of resource nodes.
  const r = rng(island.def.seed * 31 + 5);
  const busy = new Set(island.nodes.map((n) => `${n.x},${n.y}`));
  const put = (x: number, y: number, col: string) => {
    if (x >= 0 && y >= 0 && x < W && y < H) cols[y * W + x] = col;
  };
  const free = (x: number, y: number) => !busy.has(`${Math.floor(x / TILE)},${Math.floor(y / TILE)}`);
  for (let n = 0; n < 900; n++) {
    const x = Math.floor(r() * W);
    const y = Math.floor(r() * H);
    if (!free(x, y)) continue;
    const c = k(x, y);
    const pick = r();
    if (c === K.Grass && k(x, y + 2) === K.Grass) {
      if (pick < 0.35) {
        const fc = [COL.flowerY, COL.flowerW, COL.flowerP, COL.coral][Math.floor(r() * 4)];
        put(x, y, fc);
        put(x, y + 1, COL.grassDark);
        if (r() < 0.5) put(x + 1, y - 1, fc);
      } else {
        // Tuft
        put(x, y, COL.grassTip);
        put(x - 1, y + 1, COL.grassLight);
        put(x + 1, y + 1, COL.grassLight);
        put(x, y + 1, COL.grassDark);
      }
    } else if (c === K.Jungle && pick < 0.4) {
      put(x, y, COL.leafLight);
      put(x + 1, y, COL.leaf);
      put(x, y + 1, COL.jungleDeep);
    } else if (c === K.Sand) {
      if (pick < 0.1) {
        // Starfish
        put(x, y, COL.coral);
        put(x - 1, y, COL.coral);
        put(x + 1, y, COL.coral);
        put(x, y - 1, COL.coral);
        put(x - 1, y + 1, COL.coral);
        put(x + 1, y + 1, COL.coral);
      } else if (pick < 0.45) {
        put(x, y, COL.shell);
        put(x + 1, y, COL.flowerW);
        put(x, y + 1, COL.sandDark);
      } else if (pick < 0.75) {
        put(x, y, COL.rockLight);
        put(x + 1, y, COL.rock);
        put(x, y + 1, COL.sandDark);
        put(x + 1, y + 1, COL.sandDark);
      }
    }
  }

  // The dock: planks on posts, with its shadow on the water.
  for (let ty = 0; ty < MAP_H; ty++) {
    for (let tx = 0; tx < MAP_W; tx++) {
      if (island.tiles[ty][tx] !== T.Dock) continue;
      const x0 = tx * TILE + 2;
      const y0 = ty * TILE;
      for (let y = 0; y < TILE; y++) {
        for (let x = 0; x < 13; x++) put(x0 + x + 2, y0 + y + 2, ramp(WATER, 0.55, x0 + x, y0 + y));
      }
      for (let y = 0; y < TILE; y++) {
        const plank = y % 4;
        for (let x = 0; x < 12; x++) {
          let c = plank === 3 ? COL.barkDeep : x === 0 || x === 11 ? COL.bark : plank === 0 ? COL.woodLight : COL.wood;
          if (plank !== 3 && hash(x0 + x, y0 + y, 11) < 0.12) c = COL.barkLight;
          put(x0 + x, y0 + y, c);
        }
      }
      if (ty % 2 === 0) {
        for (const ox of [0, 11]) {
          put(x0 + ox, y0 + 6, COL.ink);
          put(x0 + ox, y0 + 7, COL.ink);
        }
      }
    }
  }
  const d = island.dockEnd;
  for (const ox of [-1, 12]) {
    for (let y = 0; y < 4; y++) {
      put(d.x * TILE + 2 + ox, (d.y + 1) * TILE + y - 1, y === 3 ? COL.foam : COL.barkDeep);
    }
  }

  const ground = pixelsToCanvas(W, H, (set) => {
    for (let i = 0; i < cols.length; i++) set(i, cols[i]);
  });

  // Moving water: surf that laps the beach, wave lines rolling in, shimmer and sparkles.
  const frames: HTMLCanvasElement[] = [];
  const dock = new Set<number>();
  for (let ty = 0; ty < MAP_H; ty++) for (let tx = 0; tx < MAP_W; tx++) if (island.tiles[ty][tx] === T.Dock) dock.add(ty * MAP_W + tx);
  for (let f = 0; f < WATER_FRAMES; f++) {
    const phase = (f / WATER_FRAMES) * Math.PI * 2;
    frames.push(
      pixelsToCanvas(W, H, (set) => {
        for (let py = 0; py < H; py++) {
          for (let px = 0; px < W; px++) {
            const i = py * W + px;
            if (kind[i] !== K.Water) continue;
            if (dock.has(Math.floor(py / TILE) * MAP_W + Math.floor(px / TILE))) continue;
            const h = hs[i];
            const depth = LEVEL.shore - h;
            const fx = toTile(px);
            const fy = toTile(py);
            if (depth < 0.05) {
              const n = noise(fx * 0.8 + 3, fy * 0.8);
              const reach = 0.006 + 0.014 * (0.5 + 0.5 * Math.sin(phase + n * 6.28));
              if (depth < reach) {
                set(i, depth < reach * 0.55 ? COL.white : COL.foam);
                continue;
              }
              if (depth < reach + 0.006 && bayer(px, py) < 0.5) {
                set(i, COL.lagoonLight);
                continue;
              }
            }
            // A wave line rolling toward the shore, fading as it comes in.
            const wave = 0.12 - (f / WATER_FRAMES) * 0.08;
            if (Math.abs(depth - wave) < 0.003 && noise(fx * 0.6 + 20, fy * 0.6) > 0.55) {
              set(i, COL.lagoonLight, 90 + (f / WATER_FRAMES) * 110);
              continue;
            }
            if (depth < 0.11) {
              const c = Math.abs(noise(fx * 2.1 + f * 0.12, fy * 2.1 - f * 0.08) - 0.5);
              if (c < 0.018) {
                set(i, COL.lagoonLight, 150);
                continue;
              }
            }
            // Glints: short dashes that drift with the frames.
            const gx = px - Math.floor(f * 1.5);
            if (hash(gx >> 2, py, f >> 1) < 0.004 && (gx & 3) < 3) set(i, depth > 0.15 ? COL.mid : COL.lagoonLight, depth > 0.15 ? 255 : 200);
          }
        }
      }),
    );
  }

  return { ground, frames, width: W, height: H };
}

/** A small top-down thumbnail of an island for the landing page and the sea chart. */
export function paintThumbnail(island: Island, scale = 4) {
  const W = Math.floor((MAP_W * TILE) / scale);
  const H = Math.floor((MAP_H * TILE) / scale);
  const { height, jungle, noise } = heightField(island.def);
  return pixelsToCanvas(W, H, (set) => {
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const fx = (x * scale - 7.5) / TILE;
        const fy = (y * scale - 7.5) / TILE;
        const h = height(fx, fy);
        let col: string;
        if (h < LEVEL.shore) {
          const t = Math.max(0, Math.min(1, (LEVEL.shore - h) / 0.3));
          col = h > LEVEL.shore - 0.012 ? COL.foam : ramp(WATER, t * t * 0.7 + t * 0.3, x, y);
        } else if (h < LEVEL.grass + (noise(fx * 1.7 + 9, fy * 1.7) - 0.5) * 0.03) col = ramp(SAND, 0.6 + (noise(fx + 100, fy) - 0.5), x, y);
        else col = ramp(h > LEVEL.jungle && jungle(fx, fy) ? JUNGLE : GRASS, 0.5 + (noise(fx * 0.7 + 50, fy * 0.7) - 0.5) * 0.8, x, y);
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
