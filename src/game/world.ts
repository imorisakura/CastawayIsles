import { makeNoise, rng } from "./gfx/core";
import { ISLANDS, type IslandDef, type NodeKind } from "./data";

export const TILE = 16;
export const MAP_W = 46;
export const MAP_H = 34;

export enum T {
  Deep = 0,
  Shallow = 1,
  Sand = 2,
  Grass = 3,
  Jungle = 4,
  Dock = 5,
}

export interface WorldNode {
  id: string;
  kind: NodeKind | "beacon";
  x: number; // tile
  y: number; // tile
}

export interface Island {
  def: IslandDef;
  tiles: T[][];
  nodes: WorldNode[];
  spawn: { x: number; y: number };
  /** Tile at the end of the dock, where the boat and the trader moor. */
  dockEnd: { x: number; y: number };
  /** Buried treasure, dug up with a shovel. */
  dig: { x: number; y: number };
  /** Open beach tiles next to the water: crabs walk here, crates wash up here. */
  beach: { x: number; y: number }[];
  /** Shallow tiles next to the beach, where fish swim. */
  shallows: { x: number; y: number }[];
}

/**
 * The island's height field in tile units (tile centres sit on whole numbers). Tiles are classified
 * from it at their centres; the terrain painter samples it per pixel, so coastlines are organic but
 * still match where the player can walk.
 */
export function heightField(def: IslandDef) {
  const noise = makeNoise(def.seed);
  const cx = MAP_W / 2;
  const cy = MAP_H / 2 - 1;
  const height = (x: number, y: number) => {
    const dx = (x - cx) / (MAP_W * 0.42);
    const dy = (y - cy) / (MAP_H * 0.4);
    const d = Math.sqrt(dx * dx + dy * dy);
    const n = noise(x / 6, y / 6) * 0.55 + noise(x / 2.5, y / 2.5) * 0.2;
    let h = 1.05 - d + (n - 0.38) * 0.7;
    // Fade to deep water near the map edge.
    const edge = Math.min(x - 1, y - 1, MAP_W - 2 - x, MAP_H - 2 - y);
    if (edge < 6) h -= ((6 - edge) / 6) ** 2 * 0.45;
    return h;
  };
  const jungle = (x: number, y: number) => noise(x / 4 + 40, y / 4) < def.jungle + 0.35;
  return { height, jungle, noise };
}

/** Height thresholds shared by tiles and pixels. */
export const LEVEL = { deep: 0.08, shore: 0.2, grass: 0.33, jungle: 0.62 };

const cache = new Map<number, Island>();

export function getIsland(id: number): Island {
  const hit = cache.get(id);
  if (hit) return hit;
  const island = generate(ISLANDS[id]);
  cache.set(id, island);
  return island;
}

function generate(def: IslandDef): Island {
  const { height, jungle } = heightField(def);
  const r = rng(def.seed * 7 + 3);
  const tiles: T[][] = [];
  const cx = MAP_W / 2;
  const cy = MAP_H / 2 - 1;

  for (let y = 0; y < MAP_H; y++) {
    const row: T[] = [];
    for (let x = 0; x < MAP_W; x++) {
      const h = height(x, y);
      let t: T;
      if (h < LEVEL.deep) t = T.Deep;
      else if (h < LEVEL.shore) t = T.Shallow;
      else if (h < LEVEL.grass) t = T.Sand;
      else if (h > LEVEL.jungle && jungle(x, y)) t = T.Jungle;
      else t = T.Grass;
      // keep a clear deep-water border
      if (x < 2 || y < 2 || x > MAP_W - 3 || y > MAP_H - 3) t = T.Deep;
      row.push(t);
    }
    tiles.push(row);
  }

  // Dock: from the southern beach straight down into deep water.
  let dockX = Math.round(cx);
  let beachY = -1;
  for (let y = MAP_H - 3; y > 0; y--) {
    if (tiles[y][dockX] === T.Sand || tiles[y][dockX] === T.Grass) {
      beachY = y;
      break;
    }
  }
  if (beachY < 0) beachY = Math.round(cy);
  let endY = beachY + 1;
  while (endY < MAP_H - 3 && tiles[endY][dockX] !== T.Deep) {
    tiles[endY][dockX] = T.Dock;
    endY++;
  }
  tiles[endY][dockX] = T.Dock;
  tiles[endY + 1] && (tiles[endY + 1][dockX] = T.Dock);
  const dockEnd = { x: dockX, y: endY + 1 };
  const spawn = { x: dockX, y: beachY - 1 };
  dockX = dockX + 0; // keep lint quiet about reassign

  // Nodes, each on the ground type it belongs to.
  const taken = new Set<string>();
  const key = (x: number, y: number) => `${x},${y}`;
  const reserve = (x: number, y: number) => {
    for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) taken.add(key(x + ox, y + oy));
  };
  reserve(spawn.x, spawn.y);
  for (let y = beachY - 1; y <= dockEnd.y; y++) reserve(dockEnd.x, y);

  const nearWater = (x: number, y: number) =>
    [tiles[y - 1]?.[x], tiles[y + 1]?.[x], tiles[y]?.[x - 1], tiles[y]?.[x + 1]].some((t) => t === T.Shallow || t === T.Deep);

  const wants: Record<NodeKind, (t: T, x: number, y: number) => boolean> = {
    palm: (t, x, y) => (t === T.Grass || t === T.Sand) && !nearWater(x, y),
    driftwood: (t, x, y) => t === T.Sand && nearWater(x, y),
    bush: (t) => t === T.Grass || t === T.Jungle,
    rock: (t) => t === T.Sand || t === T.Grass,
    ore: (t) => t === T.Grass || t === T.Jungle,
    crate: (t) => t === T.Sand,
    spring: (t, x, y) => t === T.Grass && Math.abs(x - cx) < 8 && Math.abs(y - cy) < 6,
  };

  const nodes: WorldNode[] = [];
  let i = 0;
  const place = (kind: WorldNode["kind"], test: (t: T, x: number, y: number) => boolean, tries = 600) => {
    for (let k = 0; k < tries; k++) {
      const x = 3 + Math.floor(r() * (MAP_W - 6));
      const y = 3 + Math.floor(r() * (MAP_H - 6));
      if (taken.has(key(x, y)) || !test(tiles[y][x], x, y)) continue;
      reserve(x, y);
      nodes.push({ id: `${def.id}-${i++}`, kind, x, y });
      return true;
    }
    return false;
  };

  if (def.id === 3) place("beacon", (t, x, y) => (t === T.Grass || t === T.Jungle) && y < cy - 2, 2000);
  for (const [kind, count] of Object.entries(def.nodes) as [NodeKind, number][]) {
    for (let c = 0; c < count; c++) place(kind, wants[kind]);
  }

  const beach: Island["beach"] = [];
  const shallows: Island["shallows"] = [];
  for (let y = 2; y < MAP_H - 2; y++) {
    for (let x = 2; x < MAP_W - 2; x++) {
      const t = tiles[y][x];
      if (t === T.Sand && nearWater(x, y) && !taken.has(key(x, y))) beach.push({ x, y });
      if (t === T.Shallow && [tiles[y - 1][x], tiles[y + 1][x], tiles[y][x - 1], tiles[y][x + 1]].includes(T.Sand)) shallows.push({ x, y });
    }
  }
  // Treasure: the open sand tile farthest from where you land.
  let dig = spawn;
  let far = -1;
  for (let y = 3; y < MAP_H - 3; y++) {
    for (let x = 3; x < MAP_W - 3; x++) {
      if (tiles[y][x] !== T.Sand || taken.has(key(x, y)) || nearWater(x, y)) continue;
      const d = Math.hypot(x - spawn.x, y - spawn.y) + r() * 3;
      if (d > far) {
        far = d;
        dig = { x, y };
      }
    }
  }
  reserve(dig.x, dig.y);

  return { def, tiles, nodes, spawn, dockEnd, dig, beach: beach.filter((b) => !(b.x === dig.x && b.y === dig.y)), shallows };
}

export const walkable = (t: T | undefined) => t === T.Sand || t === T.Grass || t === T.Jungle || t === T.Dock;
