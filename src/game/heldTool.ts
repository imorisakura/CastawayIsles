import type * as Phaser from "phaser";
import { count } from "./store";
import type { ItemId } from "./data";

export type ToolKey = "stone_axe" | "steel_axe" | "pickaxe" | "fishing_spear" | "shovel";
export type Facing = "down" | "up" | "side";
export type ToolMode = "carry" | "walk" | "swing" | "thrust";

type Inv = Partial<Record<ItemId, number>>;
const has = (inv: Inv, t: ToolKey) => count(inv, t) > 0;

/** The tool the castaway reaches for to work on something (null: bare hands). */
export function toolFor(target: string, inv: Inv): ToolKey | null {
  switch (target) {
    case "palm":
      return has(inv, "steel_axe") ? "steel_axe" : has(inv, "stone_axe") ? "stone_axe" : null;
    case "rock":
    case "ore":
      return has(inv, "pickaxe") ? "pickaxe" : null;
    case "fish":
      return has(inv, "fishing_spear") ? "fishing_spear" : null;
    case "dig":
      return has(inv, "shovel") ? "shovel" : null;
    case "crab":
      return has(inv, "fishing_spear") ? "fishing_spear" : has(inv, "steel_axe") ? "steel_axe" : has(inv, "stone_axe") ? "stone_axe" : null;
    default:
      return null;
  }
}

/** Chop and mine: a slow wind-up behind, a fast strike, a short recovery. Angle in radians. */
function swingAngle(p: number) {
  if (p < 0.55) return -0.25 - (p / 0.55) * 1.55; // raise
  if (p < 0.7) return -1.8 + ((p - 0.55) / 0.15) * 3.2; // strike
  return 1.4 - ((p - 0.7) / 0.3) * 1.65; // recover
}

/**
 * Places a held tool in the castaway's hand for the current facing, motion and phase (0..1).
 * Facing up, the tool is behind the body; otherwise in front. Facing left mirrors everything.
 */
export function poseTool(img: Phaser.GameObjects.Image, player: Phaser.GameObjects.Sprite, facing: Facing, left: boolean, mode: ToolMode, phase: number) {
  const s = left ? -1 : 1;
  let hx = 0;
  let hy = -9;
  let angle = 0;
  let behind = false;
  if (facing === "side") hx = 2 * s;
  else if (facing === "down") hx = 5;
  else {
    hx = -5;
    hy = -10;
    behind = true;
  }
  const bob = mode === "walk" ? Math.round(Math.sin(phase * Math.PI * 2)) : 0;
  if (mode === "carry" || mode === "walk") {
    // Held low and forward, like a tool carried by its handle.
    angle = facing === "side" ? 0.55 * s + bob * 0.08 * s : facing === "down" ? 0.5 : -0.45;
    hy += 1 + bob;
  } else if (mode === "swing") {
    const a = swingAngle(phase);
    if (facing === "side") angle = a * s;
    else if (facing === "down") {
      // Over the head and down toward the camera.
      angle = 0.25 + Math.max(0, a + 0.25) * 0.9;
      hy -= a < 0 ? 3 : 0;
    } else angle = -0.25 - Math.max(0, a + 0.25) * 0.9;
  } else {
    // Thrust: the spear points where you face and stabs forward.
    const reach = Math.sin(Math.min(1, phase * 1.6) * Math.PI) * 6;
    if (facing === "side") {
      angle = (Math.PI / 2) * s;
      hx += reach * s;
    } else if (facing === "down") {
      angle = Math.PI;
      hy += reach;
      hx = 3;
    } else {
      angle = 0;
      hy -= reach;
      hx = -3;
    }
  }
  img.setPosition(player.x + hx, player.y + hy);
  img.setRotation(angle);
  img.setFlipX(left && facing === "side");
  img.setDepth(player.depth + (behind ? -0.5 : 0.5));
}
