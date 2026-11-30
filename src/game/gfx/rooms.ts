import { COL, Px, bayer, hash, makeNoise, pixelsToCanvas, ramp, rng } from "./core";
import { R, type Room } from "../interior";

const T = 16;
const CAVE_FLOOR = ["#1c1a1d", "#2a2629", "#3a3438", "#4b4447", "#5e5558"];
const CAVE_WALL = ["#151316", "#252126", "#3a3337", "#564c4f", "#776a69", "#988a84"];
const PLANK = [COL.barkDeep, COL.bark, COL.barkLight, COL.wood, COL.woodLight];

/** Paints a room's floor and walls per pixel. Cave walls show a lit front face where the floor meets them. */
export function paintRoom(room: Room) {
  const W = room.w * T;
  const H = room.h * T;
  const n = makeNoise(room.island * 71 + (room.kind === "cave" ? 3 : 9));
  const raw = (px: number, py: number) => room.tiles[Math.floor(py / T)]?.[Math.floor(px / T)] ?? R.Wall;
  // Caves: warp the lookup a few pixels so walls follow ragged rock, not the tile grid.
  // The doorway and its tunnel stay straight so the way out is clear.
  const tile =
    room.kind === "cave"
      ? (px: number, py: number) => {
          if (Math.abs(px - (room.exit.x * T + 8)) < 20 && py > (room.exit.y - 3) * T) return raw(px, py);
          const wx = (n(px / 9 + 50, py / 9) - 0.5) * 12;
          const wy = (n(px / 9, py / 9 + 50) - 0.5) * 12;
          return raw(px + wx, py + wy);
        }
      : raw;
  return pixelsToCanvas(W, H, (set) => {
    for (let py = 0; py < H; py++) {
      for (let px = 0; px < W; px++) {
        const t = tile(px, py);
        let col: string;
        if (room.kind === "cave") {
          if (t === R.Wall) {
            // Front face: the lowest 14 px of a wall tile that has open floor below it.
            const below = tile(px, py + T - (py % T));
            const faceRow = py % T;
            if (below !== R.Wall && faceRow >= 2) {
              const strata = (py + Math.floor(n(px / 6, 3) * 4)) % 5 === 0 ? -0.18 : 0;
              col = ramp(CAVE_WALL, 0.35 + (faceRow / T) * 0.35 + strata + (hash(px, 0, 5) - 0.5) * 0.2, px, py);
              if (faceRow === 2) col = CAVE_WALL[4];
            } else {
              const v = n(px / 7, py / 7);
              col = ramp(CAVE_WALL, 0.05 + v * 0.22, px, py);
              // A faint rim where the rock top meets a face below.
              if (tile(px, py + 1) !== R.Wall && below !== R.Wall) col = CAVE_WALL[3];
            }
          } else {
            const v = n(px / 5 + 20, py / 5);
            col = ramp(CAVE_FLOOR, 0.35 + (v - 0.5) * 0.6 + (hash(px, py, 7) < 0.04 ? 0.35 : 0), px, py);
            if (t === R.Puddle) {
              const edge = tile(px - 2, py) !== R.Puddle || tile(px + 2, py) !== R.Puddle || tile(px, py - 2) !== R.Puddle || tile(px, py + 2) !== R.Puddle;
              col = edge ? "#263b44" : ramp(["#0f2a33", "#173a45", "#24525e"], 0.4 + (v - 0.5) * 0.6, px, py);
              if (!edge && hash(px >> 1, py, 9) < 0.02) col = "#5c9bab";
            }
            // Shadow cast by the wall above on the floor.
            if (tile(px, py - (py % T) - 1) === R.Wall && py % T < 5 && bayer(px, py) < (5 - (py % T)) / 5) col = CAVE_FLOOR[0];
            // Daylight spilling in at the entrance.
            const ex = room.exit.x * T + 8;
            const ey = room.exit.y * T + 16;
            const d = Math.hypot(px - ex, (py - ey) * 1.4);
            if (d < 60 && bayer(px, py) < (60 - d) / 70) col = ramp(["#5a5048", "#7d7166", "#a39585", "#c9bcaa"], 0.3 + (60 - d) / 90, px, py);
          }
        } else {
          // Hut: plank floor, walls of lashed poles.
          if (t === R.Wall) {
            const top = py < 2 * T;
            if (top) {
              const pole = Math.floor(px / 4) % 2;
              col = py < 6 ? COL.barkDeep : py % 12 === 0 ? COL.ropeDark : ramp(PLANK, (pole ? 0.55 : 0.4) + (py / (2 * T)) * 0.25 + (hash(px, py, 3) - 0.5) * 0.15, px, py);
              // Window letting daylight in.
              const wx = 3 * T;
              if (px >= wx && px < wx + 26 && py >= 9 && py < 25) col = px === wx || px === wx + 25 || py === 9 || py === 24 || px === wx + 13 ? COL.barkDeep : ramp([COL.lagoon, COL.lagoonLight, COL.foam], (py - 9) / 16, px, py);
            } else col = (px + py) % 7 === 0 ? COL.barkDeep : COL.bark;
          } else {
            const plank = Math.floor(py / 6);
            const seam = py % 6 === 5 || (px + plank * 23) % 40 === 0;
            col = seam ? COL.barkDeep : ramp(PLANK, 0.45 + (n(px / 9, plank) - 0.5) * 0.5 + (hash(px, plank, 1) - 0.5) * 0.15, px, py);
            // Sunlight from the window falling across the floor.
            const lx = 3 * T + 13 + (py - 2 * T) * 0.5;
            if (Math.abs(px - lx) < 14 && py < 6 * T && bayer(px, py) < 0.35) col = COL.woodLight;
          }
        }
        set(py * W + px, col);
      }
    }
  });
}

/* --------------------------------------------------------------- sprites */

function crystal(frame: number) {
  const p = new Px(16, 20);
  const C = ["#1b3f6b", "#2b6fa8", "#4fb1d8", "#9be4f0", "#e6fbff"];
  const shard = (x: number, w: number, h: number, lean: number) => {
    for (let y = 0; y < h; y++) {
      const half = Math.max(0, Math.round(w * (1 - y / h)));
      const cx = x + lean * (y / h);
      for (let dx = -half; dx <= half; dx++) p.set(cx + dx, 19 - y, ramp(C, 0.35 + (dx < 0 ? 0.35 : 0) + y / h / 3 + (frame && y === Math.floor(h * 0.6) ? 0.3 : 0), Math.round(cx + dx), 19 - y));
    }
  };
  shard(8, 2.4, 17, -1);
  shard(4, 1.6, 10, -2);
  shard(12, 1.8, 12, 2);
  p.set(7, 5 + frame, C[4]);
  return p.outline("#0b1b30");
}

function mushroom(frame: number) {
  const p = new Px(16, 12);
  const caps: [number, number, number][] = [
    [5, 7, 3.2],
    [10, 5, 3.8],
    [12, 9, 2.4],
  ];
  for (const [x, y, r] of caps) {
    p.rect(x, y, 1, 11 - y, COL.clothDark);
    p.ellipse(x + 0.5, y, r, r * 0.6, (px, py, nx, ny) => ramp(["#1f6f6a", "#36a89c", "#7fe3cf", "#d7fff4"], 0.55 - ny * 0.5 + (frame ? 0.1 : 0), px, py));
  }
  return p.outline("#0b2422");
}

function bat(frame: number) {
  const p = new Px(14, 7);
  p.rect(6, 2, 2, 3, "#2a2230");
  p.set(6, 2, "#e0565b");
  p.set(7, 2, "#e0565b");
  for (let i = 0; i < 5; i++) {
    const y = frame ? 2 + Math.floor(i / 2) : 2 - Math.floor(i / 3);
    p.set(5 - i, y, "#3d3346");
    p.set(8 + i, y, "#3d3346");
  }
  return p.outline("#100c14");
}

function bed() {
  const p = new Px(34, 26);
  p.rect(1, 4, 32, 20, COL.bark);
  p.rect(2, 5, 30, 17, COL.barkLight);
  // Blanket woven in lagoon and sand stripes, folded back at the pillow.
  for (let y = 10; y < 22; y++) for (let x = 3; x < 31; x++) p.set(x, y, Math.floor((x + 1) / 4) % 2 ? COL.lagoon : COL.sandLight);
  for (let x = 3; x < 31; x++) p.set(x, 10, COL.cloth);
  p.rect(5, 5, 11, 5, COL.cloth);
  p.rect(5, 9, 11, 1, COL.clothDark);
  p.rect(1, 22, 32, 2, COL.barkDeep);
  return p.outline();
}

function table() {
  const p = new Px(30, 22);
  p.rect(1, 3, 28, 8, COL.wood);
  p.rect(1, 3, 28, 2, COL.woodLight);
  p.rect(1, 10, 28, 2, COL.barkDeep);
  for (const x of [3, 25]) p.rect(x, 12, 2, 9, COL.bark);
  // A coconut cup and a carved bowl.
  p.ellipse(9, 5, 3, 2, COL.barkLight);
  p.ellipse(20, 6, 4, 2, COL.woodLight);
  p.rect(18, 5, 4, 1, COL.bark);
  return p.outline();
}

function stool() {
  const p = new Px(14, 14);
  p.ellipse(7, 4, 5.5, 2.4, COL.woodLight);
  p.rect(2, 5, 11, 2, COL.wood);
  for (const x of [3, 10]) p.rect(x, 7, 1, 6, COL.bark);
  return p.outline();
}

function shelf() {
  const p = new Px(32, 30);
  p.rect(1, 1, 30, 28, COL.bark);
  for (const y of [9, 19, 27]) p.rect(2, y, 28, 2, COL.wood);
  const r = rng(5);
  for (const y of [8, 18]) {
    for (let x = 4; x < 28; x += 6) {
      const h = 4 + Math.floor(r() * 3);
      const c = [COL.lagoon, COL.sandDark, COL.coral, COL.clothDark][Math.floor(r() * 4)];
      p.rect(x, y - h, 4, h, c);
      p.rect(x + 1, y - h - 1, 2, 1, COL.barkDeep);
    }
  }
  p.rect(4, 22, 10, 5, COL.rope);
  return p.outline();
}

function lamp(frame: number) {
  const p = new Px(10, 14);
  p.rect(4, 0, 2, 3, COL.rockDark);
  p.rect(2, 3, 6, 8, COL.rockDark);
  p.rect(3, 4, 4, 6, frame ? COL.flame : COL.flameHot);
  p.rect(4, 6, 2, 2, COL.white);
  p.rect(1, 11, 8, 2, COL.rockDark);
  return p.outline();
}

function rug() {
  const p = new Px(42, 26);
  p.ellipse(21, 13, 20, 12, (x, y, nx, ny) => {
    const r = Math.sqrt(nx * nx + ny * ny);
    return r > 0.9 ? COL.ropeDark : r > 0.72 ? COL.sunset : r > 0.5 ? COL.sand : r > 0.3 ? COL.lagoon : COL.sandLight;
  });
  return p;
}

/** A free-standing rock outcrop with a dark cave mouth at its foot (islands without a mountain). */
function outcrop() {
  const p = new Px(60, 46);
  const n = makeNoise(77);
  const ROCK2 = ["#2f2a27", "#4a423c", "#6a5f55", "#8f8273", "#b5a792", "#d6cab4"];
  for (let y = 0; y < 46; y++) {
    for (let x = 0; x < 60; x++) {
      const nx = (x - 30) / 29;
      const ny = (y - 30) / 26;
      const rad = 0.95 + (n(Math.atan2(ny, nx) * 2 + 5, 3) - 0.5) * 0.35;
      if (nx * nx + ny * ny > rad * rad || y > 44) continue;
      const lit = -(nx + ny * 0.8);
      const face = y > 30;
      p.set(x, y, ramp(ROCK2, (face ? 0.28 : 0.45) + lit * 0.35 + (n(x / 4, y / 4) - 0.5) * 0.3 + (hash(x, y, 3) - 0.5) * 0.1, x, y));
    }
  }
  // Moss on top, the cave mouth below.
  for (let i = 0; i < 40; i++) {
    const x = 14 + Math.floor(hash(i, 1, 9) * 30);
    const y = 6 + Math.floor(hash(i, 2, 9) * 12);
    if (p.get(x, y)) p.set(x, y, hash(i, 3, 9) < 0.5 ? COL.leafDark : COL.leaf);
  }
  p.ellipse(30, 45, 9, 13, (x, y, nx, ny) => (y > 45 ? null : nx * nx + ny * ny > 0.75 ? "#1a1716" : "#07090d"));
  return p.outline();
}

export function buildRoomSprites(): Record<string, Px> {
  return {
    crystal_0: crystal(0),
    crystal_1: crystal(1),
    mushroom_0: mushroom(0),
    mushroom: mushroom(0),
    bat_0: bat(0),
    bat_1: bat(1),
    bed: bed(),
    table: table(),
    stool: stool(),
    shelf: shelf(),
    lamp_0: lamp(0),
    lamp_1: lamp(1),
    rug: rug(),
    outcrop: outcrop(),
  };
}
