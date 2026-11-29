import { ITEM_SPRITES } from "./items-art";
/**
 * All pixel art in Castaway Isles is drawn here, in code, from one 16-colour palette (DESIGN.md).
 * A sprite is a list of rows; each character is a palette key, "." is transparent.
 */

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

export const SPRITES: Record<string, Sprite> = {
  player_down_0: [
    "......BBBB......",
    ".....BBBBBB.....",
    ".....BYYYYB.....",
    ".....YNYYNY.....",
    ".....YYYYYY.....",
    "......YPPY......",
    "....CCCCCCCC....",
    "...YCCCCCCCCY...",
    "...Y.CCCCCC.Y...",
    ".....CCCCCC.....",
    ".....SSSSSS.....",
    ".....SS..SS.....",
    ".....SS..SS.....",
    ".....YY..YY.....",
    "....YYY..YYY....",
    "................",
  ],
  player_down_1: [
    "......BBBB......",
    ".....BBBBBB.....",
    ".....BYYYYB.....",
    ".....YNYYNY.....",
    ".....YYYYYY.....",
    "......YPPY......",
    "....CCCCCCCC....",
    "...YCCCCCCCCY...",
    "...Y.CCCCCC.Y...",
    ".....CCCCCC.....",
    ".....SSSSSS.....",
    ".....SS..SS.....",
    "....SS....SS....",
    "....YY....YY....",
    "...YYY....YYY...",
    "................",
  ],
  player_up_0: [
    "......BBBB......",
    ".....BBBBBB.....",
    ".....BBBBBB.....",
    ".....BBBBBB.....",
    ".....YBBBBY.....",
    "......YYYY......",
    "....CCCCCCCC....",
    "...YCCCCCCCCY...",
    "...Y.CCCCCC.Y...",
    ".....CCCCCC.....",
    ".....SSSSSS.....",
    ".....SS..SS.....",
    ".....SS..SS.....",
    ".....YY..YY.....",
    "....YYY..YYY....",
    "................",
  ],
  player_up_1: [
    "......BBBB......",
    ".....BBBBBB.....",
    ".....BBBBBB.....",
    ".....BBBBBB.....",
    ".....YBBBBY.....",
    "......YYYY......",
    "....CCCCCCCC....",
    "...YCCCCCCCCY...",
    "...Y.CCCCCC.Y...",
    ".....CCCCCC.....",
    ".....SSSSSS.....",
    ".....SS..SS.....",
    "....SS....SS....",
    "....YY....YY....",
    "...YYY....YYY...",
    "................",
  ],
  player_side_0: [
    "......BBBB......",
    ".....BBBBBB.....",
    ".....BBYYYY.....",
    ".....BYYYNY.....",
    ".....YYYYYY.....",
    "......YYYP......",
    ".....CCCCCC.....",
    ".....CCCCCCY....",
    ".....CCCCCCY....",
    ".....CCCCCC.....",
    ".....SSSSSS.....",
    ".....SS.SS......",
    ".....SS.SS......",
    ".....YY.YY......",
    ".....YYYYYYY....",
    "................",
  ],
  player_side_1: [
    "......BBBB......",
    ".....BBBBBB.....",
    ".....BBYYYY.....",
    ".....BYYYNY.....",
    ".....YYYYYY.....",
    "......YYYP......",
    ".....CCCCCC.....",
    ".....CCCCCCY....",
    ".....CCCCCCY....",
    ".....CCCCCC.....",
    ".....SSSSSS.....",
    "....SS...SS.....",
    "....SS...SS.....",
    "....YY...YY.....",
    "...YYY...YYY....",
    "................",
  ],
  palm: [
    "....GG....GG....",
    "..GGGGG..GGGGG..",
    ".GGgGGGGGGGgGGG.",
    "GGg..GGGGGG..gGG",
    "Gg..GGgBBgGG..gG",
    "g..GG..BB..GG..g",
    "..Gg...WB...gG..",
    "..g....WB....g..",
    ".......WB.......",
    ".......BW.......",
    "......BWB.......",
    "......BW........",
    "......WB........",
    "......BWB.......",
    ".....yBWBy......",
    "....yyyyyyy.....",
  ],
  palm_stump: [
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
    "......WWWW......",
    "......BWWB......",
    "......BWWB......",
    ".....yBBBBy.....",
    "....yyyyyyy.....",
  ],
  bush: [
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
    "......gGGg......",
    "....gGGGGGGg....",
    "...gGGPGGGGGg...",
    "..gGGGGGGPGGGg..",
    "..gGPGGGGGGGGg..",
    "..ggGGGGGPGGgg..",
    "...ggGGGGGGgg...",
    "....gggggggg....",
    "................",
    "................",
  ],
  rock: [
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
    "......KKKK......",
    "....KKFKKKKK....",
    "...KKFKKKKKKK...",
    "..KKKKKKKKKIKK..",
    "..KKKKKKKKKKIK..",
    "..IKKKKKKKKKII..",
    "...IIIIIIIIII...",
    "................",
    "................",
  ],
  ore: [
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
    "......IIII......",
    "....IIKIIIII....",
    "...IIOIIIKIII...",
    "..IIIIIIOIIIII..",
    "..IKIIIIIIIOII..",
    "..IIIOIIIKIIII..",
    "..NIIIIIIIIINN..",
    "...NNNNNNNNNN...",
    "................",
    "................",
  ],
  driftwood: [
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
    "..WW............",
    "..WWWWWWWWWWBB..",
    "...BWWWWWWWWWWB.",
    "....BBBBBBBBBB..",
    "................",
    "................",
    "................",
  ],
  crate: [
    "................",
    "................",
    "................",
    "................",
    "...WWWWWWWWWW...",
    "...WBBBBBBBBW...",
    "...WBWWWWWWBW...",
    "...WBWBWWBWBW...",
    "...WBWWBBWWBW...",
    "...WBWWBBWWBW...",
    "...WBWBWWBWBW...",
    "...WBWWWWWWBW...",
    "...WBBBBBBBBW...",
    "...WWWWWWWWWW...",
    "....yyyyyyyy....",
    "................",
  ],
  spring: [
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
    "....KKKKKKKK....",
    "...KSSSSSSSSK...",
    "..KSSFSSSSSSSK..",
    "..KSSSSSSFSSSK..",
    "..KSSSSSSSSSSK..",
    "...KSSSFSSSSK...",
    "....KKKKKKKK....",
    "................",
    "................",
    "................",
  ],
  campfire_0: [
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
    ".......O........",
    "......OOP.......",
    ".....OPOOP......",
    ".....POYOO......",
    "......OYP.......",
    "....WBWBWBWB....",
    "...KBWBWBWBWK...",
    "....KKKKKKKK....",
    "................",
    "................",
  ],
  campfire_1: [
    "................",
    "................",
    "................",
    "................",
    "................",
    "........O.......",
    ".......OPO......",
    "......OOPOO.....",
    ".....POOYOP.....",
    ".....OOYYOO.....",
    "......PYO.......",
    "....WBWBWBWB....",
    "...KBWBWBWBWK...",
    "....KKKKKKKK....",
    "................",
    "................",
  ],
  beacon_unlit: [
    "......KKKK......",
    "......KNNK......",
    ".....KKKKKK.....",
    "......CPPC......",
    "......CPPC......",
    "......CCCC......",
    "......PPPP......",
    ".....CCCCCC.....",
    ".....CCCCCC.....",
    ".....PPPPPP.....",
    ".....CCCCCC.....",
    "....CCCCCCCC....",
    "....PPPPPPPP....",
    "....CCCCCCCC....",
    "...KKKKKKKKKK...",
    "..KKKKKKKKKKKK..",
  ],
  beacon_lit: [
    "....OOOOOOOO....",
    "...OOYYYYYYOO...",
    ".....KYYYYK.....",
    "......CPPC......",
    "......CPPC......",
    "......CCCC......",
    "......PPPP......",
    ".....CCCCCC.....",
    ".....CCCCCC.....",
    ".....PPPPPP.....",
    ".....CCCCCC.....",
    "....CCCCCCCC....",
    "....PPPPPPPP....",
    "....CCCCCCCC....",
    "...KKKKKKKKKK...",
    "..KKKKKKKKKKKK..",
  ],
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
  gull: [
    "................",
    "................",
    "................",
    "................",
    "................",
    "..CC........CC..",
    "...CCC....CCC...",
    ".....CCCCCC.....",
    "......CNNC......",
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
  ],
};

/** 32x16 vessels, drawn wider than a tile. */
export const WIDE_SPRITES: Record<string, Sprite> = {
  raft: [
    "................................",
    "................................",
    "................................",
    "................................",
    "................................",
    "................................",
    "................................",
    "................................",
    "......R...R...R...R...R.........",
    ".....WWWWWWWWWWWWWWWWWWWWW......",
    "....BWWWWWWWWWWWWWWWWWWWWWB.....",
    "....BWBWWBWWBWWBWWBWWBWWBWB.....",
    ".....BWWWWWWWWWWWWWWWWWWWB......",
    "......R...R...R...R...R.........",
    "...FFFFFFFFFFFFFFFFFFFFFFFFF....",
    "................................",
  ],
  sailboat: [
    "..............B.................",
    "..............BC................",
    "..............BCC...............",
    "..............BCCC..............",
    "..............BCCCC.............",
    "..............BCCCCC............",
    "..............BCCCCCC...........",
    "..............BCCCCCCC..........",
    "..............BCCCCCCCC.........",
    "..............B.................",
    "....WWWWWWWWWWBWWWWWWWWWWWWW....",
    "....BWWWWWWWWWWWWWWWWWWWWWWB....",
    ".....BBWWWWWWWWWWWWWWWWWWBB.....",
    ".......BBBBBBBBBBBBBBBBBB.......",
    "...FFFFFFFFFFFFFFFFFFFFFFFFFF...",
    "................................",
  ],
  outrigger: [
    "..........B.........B...........",
    "..........BC........BC..........",
    "..........BCC.......BCC.........",
    "..........BCCC......BCCC........",
    "..........BCCCC.....BCCCC.......",
    "..........BCCCCC....BCCCCC......",
    "..........BCCCCCC...BCCCCCC.....",
    "..........B.........B...........",
    "..IIIIIIIIBIIIIIIIIIBIIIIIIII...",
    "..IWWWWWWWWWWWWWWWWWWWWWWWWWI...",
    "...IWWWWWWWWWWWWWWWWWWWWWWWI....",
    "....IIIIIIIIIIIIIIIIIIIIIII.....",
    "......R..........R..............",
    ".....WWWWWWWWWWWWWWWWWWWW.......",
    "...FFFFFFFFFFFFFFFFFFFFFFFFFF...",
    "................................",
  ],
  trader: [
    "................................",
    ".........PPPPPPPPPPPPP..........",
    "........PCCPCCPCCPCCPCP.........",
    "........B.............B.........",
    "........B....RRRRR....B.........",
    "........B...RYYYYYR...B.........",
    "........B...RYOOOYR...B.........",
    "........B....RRRRR....B.........",
    "...WWWWWWWWWWWWWWWWWWWWWWWWW....",
    "...BWWWWWWWWWWWWWWWWWWWWWWWB....",
    "...BWWPWWWWWWWWWWWWWWWWPWWWB....",
    "....BBWWWWWWWWWWWWWWWWWWWBB.....",
    "......BBBBBBBBBBBBBBBBBBBB......",
    "................................",
    "...FFFFFFFFFFFFFFFFFFFFFFFFFF...",
    "................................",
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

/** Deterministic pseudo-random generator (mulberry32) so islands and tile noise are stable. */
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

/** 16x16 ground tiles with a little speckle so large areas are not flat. */
export function paintTile(kind: "deep" | "shallow" | "sand" | "grass" | "jungle" | "dock" | "foam", variant: number) {
  const c = document.createElement("canvas");
  c.width = c.height = 16;
  const g = c.getContext("2d")!;
  const r = rng(variant * 977 + kind.length * 131);
  const fill = (col: string) => {
    g.fillStyle = col;
    g.fillRect(0, 0, 16, 16);
  };
  const speck = (col: string, n: number, w = 1, h = 1) => {
    g.fillStyle = col;
    for (let i = 0; i < n; i++) g.fillRect(Math.floor(r() * 16), Math.floor(r() * 16), w, h);
  };
  switch (kind) {
    case "deep":
      fill(PALETTE.D);
      speck(PALETTE.S, 3, 3, 1);
      break;
    case "shallow":
      fill(PALETTE.S);
      speck(PALETTE.F, 2, 2, 1);
      speck(PALETTE.D, 2, 2, 1);
      break;
    case "foam":
      fill(PALETTE.S);
      speck(PALETTE.F, 8, 3, 1);
      break;
    case "sand":
      fill(PALETTE.Y);
      speck(PALETTE.y, 7);
      speck(PALETTE.C, 2);
      break;
    case "grass":
      fill(PALETTE.G);
      speck(PALETTE.g, 6, 1, 2);
      speck(PALETTE.y, 1);
      break;
    case "jungle":
      fill(PALETTE.g);
      speck(PALETTE.G, 6, 1, 2);
      speck(PALETTE.N, 2);
      break;
    case "dock":
      fill(PALETTE.W);
      g.fillStyle = PALETTE.B;
      for (let y = 3; y < 16; y += 4) g.fillRect(0, y, 16, 1);
      g.fillRect(3, 0, 1, 16);
      g.fillRect(12, 0, 1, 16);
      break;
  }
  return c;
}

/** Every sprite and tile canvas, painted once during loading and reused by Phaser and the title screen. */
const canvasCache = new Map<string, HTMLCanvasElement>();
export const artKeys = () => [...canvasCache.keys()];
export const getArt = (key: string) => canvasCache.get(key);

/** Paints all art, yielding to the browser between batches so the loading bar can move. */
export async function prepareArt(onProgress?: (p: number) => void) {
  if (canvasCache.size) return onProgress?.(1);
  const jobs: [string, () => HTMLCanvasElement][] = [];
  for (const k of Object.keys(SPRITES)) jobs.push([k, () => paintSprite(SPRITES[k])]);
  for (const k of Object.keys(WIDE_SPRITES)) jobs.push([k, () => paintSprite(WIDE_SPRITES[k])]);
  for (const k of Object.keys(ITEM_SPRITES)) jobs.push([k, () => paintSprite(ITEM_SPRITES[k])]);
  for (const kind of ["deep", "shallow", "sand", "grass", "jungle", "dock", "foam"] as const) {
    for (let v = 0; v < 3; v++) jobs.push([`t_${kind}_${v}`, () => paintTile(kind, v)]);
  }
  for (let i = 0; i < jobs.length; i++) {
    const [k, make] = jobs[i];
    canvasCache.set(k, make());
    if (i % 6 === 5) {
      onProgress?.((i + 1) / jobs.length);
      await new Promise((r) => setTimeout(r, 0));
    }
  }
  onProgress?.(1);
}
