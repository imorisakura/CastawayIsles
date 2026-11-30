import { ITEM_SPRITES } from "./items-art";
import { buildIcons } from "./gfx/icons";
import { buildSprites } from "./gfx/sprites";
import { paintIsland, paintThumbnail, type IslandArt } from "./gfx/terrain";
import { getIsland } from "./world";
import { useArtReady } from "./artReady";

/**
 * Art cache. World art is drawn procedurally in src/game/gfx (terrain, props, characters);
 * inventory icons are 16x16 char maps in items-art.ts. Everything is painted once while the
 * loading screen runs and reused by Phaser, the HUD and the landing page.
 */

/** UI palette, also used by the char-map item icons. */
export const PALETTE: Record<string, string> = {
  D: "#14365a", // deep sea
  S: "#2a74a8", // shallow sea
  F: "#bfe6f2", // foam
  Y: "#e8cf8f", // sand
  y: "#c9a965", // dry sand
  G: "#5c9e3a", // palm green
  g: "#2f6b35", // jungle green
  B: "#6b4428", // bark
  W: "#a5794a", // driftwood
  R: "#d8b46a", // rope
  C: "#efe6cf", // sailcloth
  K: "#7d7f86", // rock
  I: "#4b5563", // iron
  O: "#f08a3c", // sunset orange
  P: "#e0565b", // coral
  N: "#151a24", // night ink
};

export type Sprite = string[];

const UI_SPRITES: Record<string, Sprite> = {
  coin: [
    "....RRRRRR......",
    "..RROOOOOORR....",
    ".ROOYYYYYYOOR...",
    ".ROYYOOOOYYOR...",
    "ROYYOYYYYOYYOR..",
    "ROYYOYYYYYYYOR..",
    "ROYYOYYYYYYYOR..",
    "ROYYOYYYYOYYOR..",
    ".ROYYOOOOYYOR...",
    ".ROOYYYYYYOOR...",
    "..RROOOOOORR....",
    "....RRRRRR......",
    "................",
    "................",
    "................",
    "................",
  ],
};

/** Paints a sprite into a canvas at integer scale, with a 1px night-ink outline so it reads on any ground. */
export function paintSprite(sprite: Sprite, scale = 1, outline = true) {
  const h = sprite.length;
  const w = sprite[0].length;
  const c = document.createElement("canvas");
  c.width = w * scale;
  c.height = h * scale;
  const g = c.getContext("2d")!;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const k = sprite[y][x];
      if (k === "." || !PALETTE[k]) continue;
      g.fillStyle = PALETTE[k];
      g.fillRect(x * scale, y * scale, scale, scale);
    }
  }
  if (outline) {
    const solid = (x: number, y: number) => y >= 0 && y < h && x >= 0 && x < w && sprite[y][x] !== "." && !!PALETTE[sprite[y][x]];
    g.fillStyle = PALETTE.N;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (solid(x, y)) continue;
        if (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1)) g.fillRect(x * scale, y * scale, scale, scale);
      }
    }
  }
  return c;
}

const canvasCache = new Map<string, HTMLCanvasElement>();
export const artKeys = () => [...canvasCache.keys()];
export const getArt = (key: string) => canvasCache.get(key);

const islandReady = new Map<number, IslandArt>();
const islandJobs = new Map<number, Promise<IslandArt>>();
/** Paints an island's ground and water once (in stages, so the page stays responsive). */
export function loadIsland(id: number, onProgress?: (p: number) => void) {
  let job = islandJobs.get(id);
  if (!job) {
    job = paintIsland(getIsland(id), onProgress).then((a) => {
      islandReady.set(id, a);
      return a;
    });
    islandJobs.set(id, job);
  }
  return job;
}
/** The painted island; only call after loadIsland has resolved. */
export function islandArt(id: number) {
  const a = islandReady.get(id);
  if (!a) throw new Error(`Island ${id} is not painted yet`);
  return a;
}
export const islandIsReady = (id: number) => islandReady.has(id);

const thumbCache = new Map<number, HTMLCanvasElement>();
export function islandThumb(id: number) {
  let t = thumbCache.get(id);
  if (!t) {
    t = paintThumbnail(getIsland(id));
    thumbCache.set(id, t);
  }
  return t;
}

let preparing: Promise<void> | null = null;

/** Paints all art once, yielding between batches so a loading bar can move. Safe to call from anywhere. */
export function prepareArt(onProgress?: (p: number) => void, island = 0) {
  preparing ??= (async () => {
    const tick = () => new Promise((r) => setTimeout(r, 0));
    for (const [k, spr] of Object.entries({ ...ITEM_SPRITES, ...UI_SPRITES })) canvasCache.set(k, paintSprite(spr));
    onProgress?.(0.15);
    await tick();
    for (const [k, c] of Object.entries(buildIcons())) canvasCache.set(k, c);
    for (const [k, c] of Object.entries(buildSprites())) canvasCache.set(k, c);
    onProgress?.(0.55);
    await tick();
    useArtReady.getState().set();
    if (island >= 0) await loadIsland(island, (p) => onProgress?.(0.55 + p * 0.45));
    onProgress?.(1);
  })();
  return preparing.then(() => onProgress?.(1));
}
