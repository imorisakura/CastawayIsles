import { rng } from "./gfx/core";
import { ISLANDS, type NodeKind } from "./data";
import type { WorldNode } from "./world";

export type RoomKind = "cave" | "hut";

export enum R {
  Wall = 0,
  Floor = 1,
  Puddle = 2,
  Exit = 3,
}

export interface Furniture {
  kind: "bed" | "table" | "stool" | "shelf" | "rug" | "lamp";
  x: number;
  y: number;
}

/** An interior: a cave in the island's rock, or the inside of its hut. Tile units of 16 px. */
export interface Room {
  kind: RoomKind;
  island: number;
  w: number;
  h: number;
  tiles: R[][];
  /** Where the player appears, just inside the exit. */
  entry: { x: number; y: number };
  exit: { x: number; y: number };
  nodes: WorldNode[];
  crystals: { x: number; y: number }[];
  chest: { x: number; y: number } | null;
  /** The island's hidden gem lies here, in the deepest part of the cave. */
  gem: { x: number; y: number } | null;
  furniture: Furniture[];
  /** Tiles furniture blocks. */
  solid: Set<string>;
}

const cache = new Map<string, Room>();

export function getRoom(kind: RoomKind, island: number): Room {
  const k = `${kind}-${island}`;
  let room = cache.get(k);
  if (!room) {
    room = kind === "cave" ? makeCave(island) : makeHut(island);
    cache.set(k, room);
  }
  return room;
}

export const roomWalkable = (t: R | undefined) => t === R.Floor || t === R.Puddle || t === R.Exit;

/** Breadth-first distances from a tile over walkable tiles (-1 where unreachable). */
function distances(tiles: R[][], from: { x: number; y: number }) {
  const h = tiles.length;
  const w = tiles[0].length;
  const d = tiles.map((row) => row.map(() => -1));
  const q = [from];
  d[from.y][from.x] = 0;
  while (q.length) {
    const { x, y } = q.shift()!;
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h || d[ny][nx] >= 0 || !roomWalkable(tiles[ny][nx])) continue;
      d[ny][nx] = d[y][x] + 1;
      q.push({ x: nx, y: ny });
    }
  }
  return d;
}

/**
 * A cave grown with cellular automata from the island's seed, carved from the entrance at the
 * bottom, with everything unreachable filled back in. Bigger and richer on later islands.
 */
function makeCave(island: number): Room {
  const W = 34 + island * 2;
  const H = 26;
  for (let attempt = 0; attempt < 12; attempt++) {
    const r = rng(ISLANDS[island].seed * 131 + attempt * 7 + 1);
    let t: R[][] = Array.from({ length: H }, (_, y) => Array.from({ length: W }, (_, x) => (x < 2 || y < 2 || x > W - 3 || y > H - 3 || r() < 0.44 ? R.Wall : R.Floor)));
    for (let it = 0; it < 5; it++) {
      t = t.map((row, y) =>
        row.map((_, x) => {
          if (x < 2 || y < 2 || x > W - 3 || y > H - 3) return R.Wall;
          let n = 0;
          for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) if ((ox || oy) && t[y + oy][x + ox] === R.Wall) n++;
          return n >= 5 ? R.Wall : n <= 2 ? R.Floor : t[y][x];
        }),
      );
    }
    const cx = Math.floor(W / 2);
    const exit = { x: cx, y: H - 2 };
    // Tunnel from the entrance up into the cave.
    for (let y = H - 2; y > H - 9; y--) {
      t[y][cx] = R.Floor;
      if (y < H - 3) t[y][cx - 1] = R.Floor;
    }
    t[exit.y][exit.x] = R.Exit;
    const entry = { x: cx, y: H - 3 };
    const d = distances(t, entry);
    let floor = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (roomWalkable(t[y][x])) (d[y][x] < 0 ? (t[y][x] = R.Wall) : floor++);
    if (floor < 200) continue;

    // Puddles in hollows, away from the tunnel.
    for (let y = 3; y < H - 6; y++) for (let x = 3; x < W - 3; x++) if (t[y][x] === R.Floor && r() < 0.025) for (const [ox, oy] of [[0, 0], [1, 0], [0, 1]]) if (t[y + oy][x + ox] === R.Floor) t[y + oy][x + ox] = R.Puddle;

    const cells: { x: number; y: number; d: number; wall: number }[] = [];
    for (let y = 2; y < H - 2; y++) {
      for (let x = 2; x < W - 2; x++) {
        if (t[y][x] !== R.Floor || d[y][x] < 0) continue;
        let wall = 0;
        for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (t[y + oy][x + ox] === R.Wall) wall++;
        cells.push({ x, y, d: d[y][x], wall });
      }
    }
    cells.sort((a, b) => b.d - a.d);
    const used = new Set<string>();
    const near = (x: number, y: number, rad: number) => [...used].some((k) => {
      const [ux, uy] = k.split(",").map(Number);
      return Math.abs(ux - x) <= rad && Math.abs(uy - y) <= rad;
    });
    const take = (c: { x: number; y: number }) => used.add(`${c.x},${c.y}`);
    const gem = cells[0];
    take(gem);
    const chest = cells.find((c) => c.wall >= 2 && Math.hypot(c.x - gem.x, c.y - gem.y) > 8) ?? cells[Math.floor(cells.length * 0.2)];
    take(chest);
    for (let y = entry.y - 2; y <= exit.y; y++) for (let x = cx - 2; x <= cx + 2; x++) used.add(`${x},${y}`);

    const nodes: WorldNode[] = [];
    const place = (kind: NodeKind, n: number, test: (c: (typeof cells)[number]) => boolean) => {
      const pool = cells.filter((c) => test(c) && !near(c.x, c.y, 1));
      for (let i = 0; i < n && pool.length; i++) {
        const c = pool.splice(Math.floor(r() * pool.length), 1)[0];
        if (near(c.x, c.y, 1)) continue;
        take(c);
        nodes.push({ id: `cave${island}-${nodes.length}`, kind, x: c.x, y: c.y });
      }
    };
    place("rock", 7 + island, (c) => c.wall >= 1);
    place("ore", 1 + island, (c) => c.wall >= 1 && c.d > 10);
    place("mushroom", 5, (c) => c.wall >= 1);
    const crystals: Room["crystals"] = [];
    const cpool = cells.filter((c) => c.wall >= 1 && !near(c.x, c.y, 0));
    for (let i = 0; i < 9 && cpool.length; i++) {
      const c = cpool.splice(Math.floor(r() * cpool.length), 1)[0];
      if (near(c.x, c.y, 1)) continue;
      take(c);
      crystals.push({ x: c.x, y: c.y });
    }
    const solid = new Set<string>([...nodes.filter((n) => n.kind !== "mushroom").map((n) => `${n.x},${n.y}`), ...crystals.map((c) => `${c.x},${c.y}`), `${chest.x},${chest.y}`]);
    return { kind: "cave", island, w: W, h: H, tiles: t, entry, exit, nodes, crystals, chest: { x: chest.x, y: chest.y }, gem: { x: gem.x, y: gem.y }, furniture: [], solid };
  }
  throw new Error("Could not grow a cave");
}

/** The hut: one room of lashed poles with a bed, a table and a shelf. */
function makeHut(island: number): Room {
  const W = 12;
  const H = 9;
  const t: R[][] = Array.from({ length: H }, (_, y) => Array.from({ length: W }, (_, x) => (x === 0 || x === W - 1 || y < 2 || y === H - 1 ? R.Wall : R.Floor)));
  const exit = { x: Math.floor(W / 2), y: H - 1 };
  t[exit.y][exit.x] = R.Exit;
  const furniture: Furniture[] = [
    { kind: "bed", x: 2, y: 3 },
    { kind: "shelf", x: 9, y: 2 },
    { kind: "table", x: 8, y: 5 },
    { kind: "stool", x: 7, y: 6 },
    { kind: "lamp", x: 8, y: 4 },
    { kind: "rug", x: 5, y: 5 },
  ];
  const solid = new Set<string>(["1,3", "2,3", "1,4", "2,4", "9,2", "10,2", "8,5", "9,5"]);
  return { kind: "hut", island, w: W, h: H, tiles: t, entry: { x: exit.x, y: H - 2 }, exit, nodes: [], crystals: [], chest: null, gem: null, furniture, solid };
}
