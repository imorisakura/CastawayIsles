import * as Phaser from "phaser";
import { artKeys, getArt } from "./art";
import { currentProfile } from "./settings";

/** Shared by every Phaser scene: font, colour helper, zoom rule and the art registry. */
export const FONT = "Pixelify Sans, monospace";
export const hex = (c: string) => Phaser.Display.Color.HexStringToColor(c).color;
export const zoomFor = (w: number, h: number) => (Math.min(w, h) < 560 ? 2 : Math.max(w, h) > 2200 ? 4 : 3);

/** Camera zoom for a canvas of w x h pixels, at the current render scale (graphics setting). */
export const viewZoom = (w: number, h: number) => {
  const s = currentProfile().renderScale;
  return zoomFor(w / s, h / s) * s;
};

/** Registers every painted canvas as a texture and builds the animations, once per game. */
export function registerArt(scene: Phaser.Scene) {
  if (scene.textures.exists("player_down_0")) return;
  for (const k of artKeys()) scene.textures.addCanvas(k, getArt(k)!);
  const anim = (key: string, frames: string[], rate: number, repeat = -1) =>
    scene.anims.create({ key, frames: frames.map((f) => ({ key: f })), frameRate: rate, repeat });
  for (const d of ["down", "up", "side"]) {
    anim(`walk_${d}`, [0, 1, 2, 3].map((f) => `player_${d}_${f}`), 8);
    anim(`work_${d}`, [4, 5].map((f) => `player_${d}_${f}`), 5);
  }
  anim("fire", [0, 1, 2, 3].map((f) => `campfire_${f}`), 8);
  anim("beacon_fire", [0, 1, 2, 3].map((f) => `beacon_lit_${f}`), 8);
  anim("spring", ["spring_0", "spring_1"], 2);
  anim("trader", ["trader_0", "trader_1"], 1.5);
  anim("crab_walk", ["crab_0", "crab_1"], 6);
  anim("crab_angry", ["crab_angry_0", "crab_angry_1"], 9);
  anim("gull_fly", ["gull_0", "gull_1"], 5);
  anim("fish_swim", ["fish_0", "fish_1"], 4);
  anim("marker", ["marker_0", "marker_1"], 3);
  anim("cairn_flag", ["cairn_0", "cairn_1"], 3);
  anim("gem_twinkle", [0, 1, 2, 3].map((f) => `gem_${f}`), 5);
  anim("crystal_glow", ["crystal_0", "crystal_1"], 2);
  anim("bat_fly", ["bat_0", "bat_1"], 10);
}

