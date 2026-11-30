import { makeNoise, rng } from "./gfx/core";
import { ISLANDS, type IslandDef, type NodeKind } from "./data";

export const TILE = 16;
export const MAP_W = 84;
export const MAP_H = 62;

export enum T {
  Deep = 0,
  Shallow = 1,
  Sand = 2,
  Grass = 3,
  Jungle = 4,
  Dock = 5,
  /** Rock of a mountain: too steep to walk. */
  Mountain = 6,
  /** The mouth of a mountain cave: walkable. */
  Cave = 7,
  /** A trail cut into the mountain: walkable. */
  Trail = 8,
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
  /** The hut: base centre tile. It covers x-1..x+1, y-1..y; the door is at (x, y+1). */
  hut: { x: number; y: number };
  /** Worn dirt paths, as tile-space polylines. */
  paths: { x: number; y: number }[][];
  /** The hidden gem's tile (a cave mouth on islands with a mountain). */
  gem: { x: number; y: number };
  /** Tiles of the switchback trail up the mountain, foot to summit, in order. */
  trail: { x: number; y: number }[];
  /** The summit lookout, if the island has a mountain. */
  summit: { x: number; y: number } | null;
  /** Open ground at the foot of the trail, where its signpost stands. */
  trailhead: { x: number; y: number } | null;
  /** Cave mouth: at the foot of the mountain, or in a rock outcrop on islands without one. */
  cave: { x: number; y: number } | null;
  /** True when the cave is in a free-standing rock outcrop (its sprite covers outcropTiles). */
  outcrop: boolean;
  /** Undergrowth the player walks through, in pixels. */
  decor: { kind: "fern" | "tallgrass" | "beachgrass" | "pebbles"; x: number; y: number }[];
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
    // Three octaves: bays and headlands, coves, then a ragged edge.
    const n = noise(x / 11, y / 11) * 0.5 + noise(x / 5, y / 5) * 0.3 + noise(x / 2.2, y / 2.2) * 0.12;
    let h = 1.05 - d + (n - 0.46) * 0.8;
    // Fade to deep water near the map edge.
    const edge = Math.min(x - 1, y - 1, MAP_W - 2 - x, MAP_H - 2 - y);
    if (edge < 6) h -= ((6 - edge) / 6) ** 2 * 0.45;
    return h;
  };
  const jungle = (x: number, y: number) => noise(x / 4 + 40, y / 4) < def.jungle + 0.35;
  // Mountain uplift: a rough cone with ridges. Rock where it is high enough.
  const m = def.mountain;
  const mount = (x: number, y: number) => {
    if (!m) return 0;
    const dx = x - m.x * MAP_W;
    const dy = (y - m.y * MAP_H) * 1.25;
    const d = Math.sqrt(dx * dx + dy * dy) / (m.r * (0.85 + noise(Math.atan2(dy, dx) * 2 + 30, 5) * 0.3));
    if (d >= 1) return 0;
    const ridge = 1 - Math.abs(noise(x / 2.6 + 200, y / 2.6) - 0.5) * 1.6;
    return m.h * (1 - d * d) ** 1.4 * (0.78 + ridge * 0.3);
  };
  return { height: (x: number, y: number) => height(x, y) + mount(x, y), jungle, noise, mount };
}

/** Height thresholds shared by tiles and pixels. */
export const LEVEL = { deep: 0.08, shore: 0.2, grass: 0.33, jungle: 0.62, rock: 0.42 };

const cache = new Map<number, Island>();

export function getIsland(id: number): Island {
  const hit = cache.get(id);
  if (hit) return hit;
  const island = generate(ISLANDS[id]);
  cache.set(id, island);
  return island;
}

function generate(def: IslandDef): Island {
  const { height, jungle, mount } = heightField(def);
  const r = rng(def.seed * 7 + 3);
  const tiles: T[][] = [];
  const cx = MAP_W / 2;
  const cy = MAP_H / 2 - 1;

  for (let y = 0; y < MAP_H; y++) {
    const row: T[] = [];
    for (let x = 0; x < MAP_W; x++) {
      const h = height(x, y);
      let t: T;
      if (mount(x, y) > LEVEL.rock && h >= LEVEL.grass) t = T.Mountain;
      else if (h < LEVEL.deep) t = T.Deep;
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
  const dry = (t: T | undefined) => t === T.Sand || t === T.Grass;

  // The hut: on dry open ground a short walk inland from where you land.
  let hut = { x: spawn.x + 3, y: spawn.y - 3 };
  let bestHut = 1e9;
  for (let y = 4; y < MAP_H - 4; y++) {
    for (let x = 4; x < MAP_W - 4; x++) {
      const d = Math.hypot(x - spawn.x, y - spawn.y);
      if (d < 4 || d > 12) continue;
      let ok = true;
      for (let oy = -2; oy <= 2 && ok; oy++) for (let ox = -2; ox <= 2 && ok; ox++) ok = dry(tiles[y + oy]?.[x + ox]) && !nearWater(x + ox, y + oy) && !taken.has(key(x + ox, y + oy));
      if (!ok) continue;
      const score = Math.abs(d - 6) + (tiles[y][x] === T.Grass ? 0 : 1.5) + r() * 0.5;
      if (score < bestHut) {
        bestHut = score;
        hut = { x, y };
      }
    }
  }
  for (let oy = -2; oy <= 2; oy++) for (let ox = -2; ox <= 2; ox++) taken.add(key(hut.x + ox, hut.y + oy));

  const wants: Record<NodeKind, (t: T, x: number, y: number) => boolean> = {
    palm: (t, x, y) => (t === T.Grass || t === T.Sand) && !nearWater(x, y),
    driftwood: (t, x, y) => t === T.Sand && nearWater(x, y),
    bush: (t) => t === T.Grass || t === T.Jungle,
    rock: (t) => t === T.Sand || t === T.Grass,
    ore: (t) => t === T.Grass || t === T.Jungle,
    crate: (t) => t === T.Sand,
    spring: (t, x, y) => t === T.Grass && Math.hypot(x - cx, (y - cy) * 1.3) < 16,
    mushroom: () => false,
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

  // Hidden gem: in a cave at the foot of the mountain, or deep in the interior far from people.
  let cave: Island["cave"] = null;
  let gem = { x: hut.x, y: hut.y - 3 };
  if (def.mountain) {
    let best = -1;
    for (let y = 3; y < MAP_H - 4; y++) {
      for (let x = 3; x < MAP_W - 3; x++) {
        if (tiles[y][x] !== T.Mountain || tiles[y - 1][x] !== T.Mountain) continue;
        if (!walkable(tiles[y + 1][x]) || tiles[y + 1][x] === T.Dock || taken.has(key(x, y + 1))) continue;
        if (tiles[y][x - 1] !== T.Mountain || tiles[y][x + 1] !== T.Mountain) continue;
        const score = y - Math.abs(x - def.mountain.x * MAP_W) * 0.4 + r();
        if (score > best) {
          best = score;
          cave = { x, y };
        }
      }
    }
    if (cave) {
      tiles[cave.y][cave.x] = T.Cave;
      gem = { ...cave };
      reserve(cave.x, cave.y + 1);
    }
  }
  let outcrop = false;
  if (!cave) {
    // A rock outcrop deep inland: needs open dry ground for its footprint and the doorstep.
    let far = -1;
    for (let y = 5; y < MAP_H - 4; y++) {
      for (let x = 4; x < MAP_W - 4; x++) {
        const t = tiles[y][x];
        if ((t !== T.Jungle && t !== T.Grass) || taken.has(key(x, y))) continue;
        let ok = true;
        for (let oy = -3; oy <= 1 && ok; oy++) for (let ox = -2; ox <= 2 && ok; ox++) ok = (tiles[y + oy]?.[x + ox] === T.Grass || tiles[y + oy]?.[x + ox] === T.Jungle) && !taken.has(key(x + ox, y + oy));
        if (!ok) continue;
        const d = Math.min(Math.hypot(x - hut.x, y - hut.y), Math.hypot(x - spawn.x, y - spawn.y)) + (t === T.Jungle ? 6 : 0) + r() * 2;
        if (d > far) {
          far = d;
          gem = { x, y };
        }
      }
    }
  }
  if (!cave) {
    cave = { ...gem };
    outcrop = true;
    for (let oy = -3; oy <= 1; oy++) for (let ox = -2; ox <= 2; ox++) taken.add(key(gem.x + ox, gem.y + oy));
  }
  taken.add(key(gem.x, gem.y));

  // A switchback trail from the foot of the mountain to its summit.
  const trail: Island["trail"] = [];
  let summit: Island["summit"] = null;
  let trailhead: Island["trailhead"] = null;
  if (def.mountain) {
    let peak = { x: 0, y: 0 };
    let top = -1;
    for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) if (tiles[y][x] === T.Mountain && mount(x, y) > top) ((top = mount(x, y)), (peak = { x, y }));
    let start: { x: number; y: number } | null = null;
    let gate: { x: number; y: number } | null = null;
    let best = 1e9;
    for (let y = 3; y < MAP_H - 4; y++) {
      for (let x = 3; x < MAP_W - 3; x++) {
        if (tiles[y][x] !== T.Mountain) continue;
        // An entrance on any side: a mountain tile with open ground next to it, away from the cave.
        const side = [
          [0, 1],
          [-1, 0],
          [1, 0],
          [0, -1],
        ].find(([dx, dy]) => dry(tiles[y + dy]?.[x + dx]) && !taken.has(key(x + dx, y + dy)));
        if (!side || (cave && Math.hypot(x - cave.x, y - cave.y) < 5) || Math.hypot(x - peak.x, y - peak.y) < 4) continue;
        const score = Math.hypot(x - hut.x, y - hut.y) + (side[1] === 1 ? 0 : 3);
        if (score < best) {
          best = score;
          start = { x, y };
          gate = { x: x + side[0], y: y + side[1] };
        }
      }
    }
    if (start) {
      trailhead = gate;
      // Waypoints climb a few rows at a time, swinging left and right: a switchback.
      const pts = [start];
      const rows = start.y - peak.y;
      const legs = Math.max(2, Math.round(rows / 3));
      for (let i = 1; i < legs; i++) {
        const u = i / legs;
        const y = Math.round(start.y - rows * u);
        const x = Math.round(start.x + (peak.x - start.x) * u + (i % 2 ? 3 : -3));
        pts.push({ x: tiles[y]?.[x] === T.Mountain ? x : Math.round(start.x + (peak.x - start.x) * u), y });
      }
      pts.push(peak);
      const carve = (x: number, y: number) => {
        if (tiles[y]?.[x] === T.Mountain || tiles[y]?.[x] === T.Trail) {
          if (tiles[y][x] !== T.Trail) trail.push({ x, y });
          tiles[y][x] = T.Trail;
        }
      };
      for (let i = 0; i < pts.length - 1; i++) {
        let { x, y } = pts[i];
        const b = pts[i + 1];
        carve(x, y);
        // Across first, then up: 4-connected so the path is always walkable.
        while (x !== b.x) {
          x += Math.sign(b.x - x);
          carve(x, y);
        }
        while (y !== b.y) {
          y += Math.sign(b.y - y);
          carve(x, y);
        }
      }
      for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) carve(peak.x + ox, peak.y + oy);
      summit = peak;
      reserve(start.x, start.y + 1);
    }
  }

  // Worn paths: dock to hut door, and on to the nearest spring.
  const paths: Island["paths"] = [[{ x: spawn.x, y: spawn.y + 1 }, { x: spawn.x, y: spawn.y - 1 }, { x: hut.x, y: hut.y + 1 }]];
  const springs = nodes.filter((n) => n.kind === "spring").sort((a, b) => Math.hypot(a.x - hut.x, a.y - hut.y) - Math.hypot(b.x - hut.x, b.y - hut.y));
  if (springs[0]) paths.push([{ x: hut.x, y: hut.y + 1 }, { x: (hut.x + springs[0].x) / 2 + (r() - 0.5) * 4, y: (hut.y + springs[0].y) / 2 }, { x: springs[0].x, y: springs[0].y + 1 }]);

  // Undergrowth, kept off nodes, the hut and the paths' ends.
  const decor: Island["decor"] = [];
  for (let k = 0; k < 1400 && decor.length < 260; k++) {
    const x = 3 + Math.floor(r() * (MAP_W - 6));
    const y = 3 + Math.floor(r() * (MAP_H - 6));
    if (taken.has(key(x, y))) continue;
    const t = tiles[y][x];
    const px = x * TILE + 2 + Math.floor(r() * 12);
    const py = y * TILE + 4 + Math.floor(r() * 10);
    if (t === T.Jungle) decor.push({ kind: r() < 0.6 ? "fern" : "tallgrass", x: px, y: py });
    else if (t === T.Grass) decor.push({ kind: r() < 0.65 ? "tallgrass" : r() < 0.5 ? "fern" : "pebbles", x: px, y: py });
    else if (t === T.Sand && !nearWater(x, y)) decor.push({ kind: r() < 0.7 ? "beachgrass" : "pebbles", x: px, y: py });
  }

  return { def, tiles, nodes, spawn, dockEnd, dig, beach: beach.filter((b) => !(b.x === dig.x && b.y === dig.y)), shallows, hut, paths, decor, gem, cave, outcrop, trail, summit, trailhead };
}

/** Tiles a rock outcrop covers (solid); its cave mouth is the tile below them. */
export const outcropTiles = (c: { x: number; y: number }) => [-1, 0, 1].flatMap((ox) => [-2, -1].map((oy) => `${c.x + ox},${c.y + oy}`));

/** Tiles the hut stands on (solid). */
export const hutTiles = (h: { x: number; y: number }) => [-1, 0, 1].flatMap((ox) => [-1, 0].map((oy) => `${h.x + ox},${h.y + oy}`));

export const walkable = (t: T | undefined) => t === T.Sand || t === T.Grass || t === T.Jungle || t === T.Dock || t === T.Cave || t === T.Trail;
