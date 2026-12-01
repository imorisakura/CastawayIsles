import * as Phaser from "phaser";
import { getArt } from "./art";
import { ISLANDS, ITEMS, NODES, type ItemId, type NodeKind } from "./data";
import { COL } from "./gfx/core";
import { paintRoom } from "./gfx/rooms";
import { SHADOW_GAP } from "./gfx/sprites";
import { useHud } from "./hud";
import { R, getRoom, roomWalkable, type Room } from "./interior";
import { FONT, hex, registerArt, viewZoom } from "./sceneKit";
import { setMood, sfx } from "./audio";
import { poseTool, toolFor, type ToolKey } from "./heldTool";
import { currentProfile } from "./settings";
import { count, isNight, useGame } from "./store";
import type { WorldNode } from "./world";

const T = 16;
const SPEED = 58;

type Target = { kind: "node"; node: WorldNode } | { kind: "chest" } | { kind: "gem" } | { kind: "bed" } | { kind: "exit" };

/** Loot in each island's cave chest (once per run). */
const CAVE_LOOT: Partial<Record<ItemId, number>>[] = [
  { rope: 2, cloth: 2, ration: 1 },
  { cloth: 3, rope: 2, water_flask: 1 },
  { iron: 3, ration: 1, rope: 1 },
  { water_flask: 2, ration: 2, cloth: 1 },
];

/**
 * Inside a cave or the hut. Same controls as the island: walk, E to act. Caves are dark: light
 * comes from the castaway, glowing crystals and mushrooms, and daylight at the entrance. Walk
 * back out through the entrance to return to the island.
 */
export class InteriorScene extends Phaser.Scene {
  private room!: Room;
  private player!: Phaser.GameObjects.Sprite;
  private shadow!: Phaser.GameObjects.Image;
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private facing: "down" | "up" | "side" = "up";
  private flip = false;
  private sprites = new Map<string, Phaser.GameObjects.Image | Phaser.GameObjects.Sprite>();
  private solid = new Set<string>();
  private gemSpr?: Phaser.GameObjects.Sprite;
  private chestSpr?: Phaser.GameObjects.Image;
  private dark!: Phaser.GameObjects.RenderTexture;
  private marker!: Phaser.GameObjects.Sprite;
  private chips!: Phaser.GameObjects.Particles.ParticleEmitter;
  private bats: { spr: Phaser.GameObjects.Sprite; ph: number; r: number; cx: number; cy: number }[] = [];
  private work: null | { target: Target; t: number; dur: number } = null;
  private seenActs = 0;
  private leaving = false;
  private ready = false;
  private stepT = 0;
  private workT = 0;
  private tool!: Phaser.GameObjects.Image;
  private held: ToolKey | null = null;
  private moving = false;
  private fpsAt = 0;
  private walkPhase = 0;

  constructor() {
    super("interior");
  }

  create() {
    this.ready = false;
    this.leaving = false;
    this.work = null;
    this.sprites.clear();
    this.bats = [];
    registerArt(this);
    const g = useGame.getState();
    const inside = g.inside ?? { kind: "cave" as const, island: g.island };
    this.room = getRoom(inside.kind, inside.island);
    const room = this.room;
    const W = room.w * T;
    const H = room.h * T;
    const key = `room_${room.kind}_${room.island}`;
    if (!this.textures.exists(key)) this.textures.addCanvas(key, paintRoom(room));
    this.add.image(0, 0, key).setOrigin(0).setDepth(0);
    this.solid = new Set(room.solid);

    const at = (x: number, y: number) => ({ x: x * T + 8, y: y * T + 15 });
    const shadowFor = (tex: string, x: number, y: number) => {
      if (!this.textures.exists(`${tex}_sh`)) return;
      this.add.image(x - getArt(tex)!.width / 2, y - (SHADOW_GAP[tex] ?? 0) - 1, `${tex}_sh`).setOrigin(0).setAlpha(0.3).setDepth(1);
    };

    for (const n of room.nodes) {
      const p = at(n.x, n.y);
      const tex = n.kind === "rock" ? `rock_${n.x % 3}` : n.kind === "ore" ? `ore_${n.y % 3}` : "mushroom_0";
      shadowFor(tex, p.x, p.y);
      const spr = this.add.image(p.x, p.y, tex).setOrigin(0.5, 1).setDepth(100 + p.y);
      if ((g.depleted[n.id] ?? 0) > Date.now()) spr.setVisible(false);
      this.sprites.set(n.id, spr);
    }
    for (const c of room.crystals) {
      const p = at(c.x, c.y);
      this.add.sprite(p.x, p.y, "crystal_0").setOrigin(0.5, 1).setDepth(100 + p.y).play({ key: "crystal_glow", startFrame: (c.x + c.y) % 2 });
    }
    const roomKey = `${room.kind}-${room.island}`;
    if (room.chest) {
      const p = at(room.chest.x, room.chest.y);
      shadowFor("crate", p.x, p.y);
      this.chestSpr = this.add.image(p.x, p.y, g.looted.includes(roomKey) ? "crate_open" : "chest").setOrigin(0.5, 1).setDepth(100 + p.y);
    }
    if (room.gem && !(g.tally.gems ?? []).includes(room.island)) {
      const p = at(room.gem.x, room.gem.y);
      this.gemSpr = this.add.sprite(p.x, p.y - 2, "gem_0").setOrigin(0.5, 1).setDepth(100 + p.y).setAlpha(0).play("gem_twinkle");
    }
    for (const f of room.furniture) {
      const x = f.x * T + (f.kind === "bed" ? 17 : f.kind === "table" || f.kind === "shelf" ? 16 : 8);
      const y = f.y * T + (f.kind === "rug" ? 13 : 16);
      const tex = f.kind === "lamp" ? "lamp_0" : f.kind;
      if (f.kind !== "rug") shadowFor(tex, x, y);
      const spr = this.add.image(x, y, tex).setOrigin(0.5, 1).setDepth(f.kind === "rug" ? 2 : f.kind === "lamp" ? 100 + y + 20 : 100 + y);
      this.sprites.set(`f-${f.kind}`, spr);
    }
    if (room.kind === "cave") {
      for (let i = 0; i < 3; i++) {
        const cx = (4 + Math.random() * (room.w - 8)) * T;
        const cy = (3 + Math.random() * (room.h - 10)) * T;
        this.bats.push({ spr: this.add.sprite(cx, cy, "bat_0").setDepth(9000).play("bat_fly"), ph: Math.random() * 6, r: 20 + Math.random() * 30, cx, cy });
      }
    }

    const e = at(room.entry.x, room.entry.y);
    this.shadow = this.add.image(e.x, e.y, "shadow_12").setAlpha(0.3).setDepth(2);
    this.player = this.add.sprite(e.x, e.y - 1, "player_up_0").setOrigin(0.5, 1);
    this.tool = this.add.image(0, 0, "tool_pickaxe").setOrigin(0.5, 1).setVisible(false);
    this.marker = this.add.sprite(0, 0, "marker_0").setDepth(9100).setVisible(false).play("marker");
    this.chips = this.add.particles(0, 0, "chip_stone", { speed: { min: 25, max: 70 }, angle: { min: 200, max: 340 }, gravityY: 220, lifespan: 520, emitting: false }).setDepth(9200);

    this.dark = this.add.renderTexture(0, 0, W, H).setOrigin(0).setDepth(9500);
    const cam = this.cameras.main;
    cam.setBackgroundColor("#07090d").setZoom(viewZoom(this.scale.width, this.scale.height)).startFollow(this.player, true, 0.14, 0.14).setRoundPixels(true);
    if (W * cam.zoom > cam.width || H * cam.zoom > cam.height) cam.setBounds(0, 0, W, H);
    else cam.centerOn(W / 2, H / 2).stopFollow();
    cam.fadeIn(450, 7, 9, 13);

    const kb = this.input.keyboard!;
    this.keys = kb.addKeys("W,A,S,D,UP,DOWN,LEFT,RIGHT,E,SPACE") as Record<string, Phaser.Input.Keyboard.Key>;
    this.seenActs = useHud.getState().acts;
    const label = this.add
      .text(cam.width / 2, 40, room.kind === "cave" ? `Cave of ${ISLANDS[room.island].name}` : `Hut on ${ISLANDS[room.island].name}`, { fontFamily: FONT, fontSize: "22px", color: COL.flowerW, stroke: COL.ink, strokeThickness: 4 })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(9900);
    label.setScale(1 / cam.zoom).setPosition(cam.width / 2, 30);
    this.tweens.add({ targets: label, alpha: 0, delay: 1800, duration: 700 });

    if (typeof window !== "undefined" && new URLSearchParams(window.location.search).has("debug")) {
      const dbg = (window as unknown as { __castaway?: Record<string, unknown> }).__castaway ?? {};
      (window as unknown as { __castaway: unknown }).__castaway = {
        ...dbg,
        room: () => this.room,
        teleport: (tx: number, ty: number) => this.player.setPosition(tx * T + 8, ty * T + 14),
        face: (dir: "down" | "up" | "side", left = false) => {
          this.facing = dir;
          this.flip = left;
        },
        player: () => ({ x: this.player.x, y: this.player.y }),
        scene: () => "interior",
      };
    }
    this.ready = true;
  }

  private tileAt(px: number, py: number) {
    const tx = Math.floor(px / T);
    const ty = Math.floor(py / T);
    return { tx, ty, t: this.room.tiles[ty]?.[tx] };
  }

  private blocked(px: number, py: number) {
    const { tx, ty, t } = this.tileAt(px, py);
    return !roomWalkable(t) || this.solid.has(`${tx},${ty}`);
  }

  private facingPoint(reach = 10) {
    return {
      x: this.player.x + (this.facing === "side" ? (this.flip ? -reach : reach) : 0),
      y: this.player.y - 4 + (this.facing === "down" ? reach : this.facing === "up" ? -reach : 0),
    };
  }

  private target(): Target | null {
    const g = useGame.getState();
    const f = this.facingPoint();
    const room = this.room;
    const near = (x: number, y: number, r: number) => Math.hypot(x * T + 8 - f.x, y * T + 10 - f.y) < r;
    if (this.gemSpr && Math.hypot(this.gemSpr.x - this.player.x, this.gemSpr.y - this.player.y) < 22) return { kind: "gem" };
    if (room.chest && near(room.chest.x, room.chest.y, 18) && !g.looted.includes(`${room.kind}-${room.island}`)) return { kind: "chest" };
    for (const n of room.nodes) if ((g.depleted[n.id] ?? 0) <= Date.now() && near(n.x, n.y, 17)) return { kind: "node", node: n };
    const bed = room.furniture.find((x) => x.kind === "bed");
    if (bed && Math.hypot(bed.x * T + 17 - this.player.x, bed.y * T + 24 - this.player.y) < 26) return { kind: "bed" };
    if (Math.hypot(room.exit.x * T + 8 - this.player.x, room.exit.y * T + 8 - this.player.y) < 18) return { kind: "exit" };
    return null;
  }

  private promptFor(t: Target | null) {
    const g = useGame.getState();
    if (!t) return null;
    if (t.kind === "gem") return "E: Pick up the hidden gem";
    if (t.kind === "chest") return "E: Open the old chest";
    if (t.kind === "bed") return g.clock > 240 * 0.6 || isNight(g.clock) ? "E: Sleep until morning" : "E: Nap for two hours";
    if (t.kind === "exit") return this.room.kind === "cave" ? "E: Leave the cave" : "E: Go outside";
    const def = NODES[t.node.kind as NodeKind];
    if (def.tool && !count(g.inventory, def.tool)) return `${def.label}: needs a ${ITEMS[def.tool].name.toLowerCase()}`;
    return `E: ${t.node.kind === "mushroom" ? "Pick" : "Break"} ${t.node.kind === "rock" ? "cave rock" : def.label.toLowerCase()}`;
  }

  private leave() {
    if (this.leaving) return;
    this.leaving = true;
    const g = useGame.getState();
    const isl = this.room.island;
    sfx("door");
    this.cameras.main.fadeOut(350, 7, 9, 13);
    this.cameras.main.once("camerafadeoutcomplete", () => {
      g.setInside(null);
      useHud.getState().setReturnTo({ place: this.room.kind, island: isl });
      this.scene.start("island");
    });
  }

  private act(t: Target) {
    const g = useGame.getState();
    if (t.kind === "exit") return this.leave();
    if (t.kind === "bed") return useHud.getState().startSleep("hut");
    if (t.kind === "gem") {
      const gs = this.gemSpr!;
      this.chips.setTexture("splash");
      this.chips.explode(14, gs.x, gs.y - 6);
      this.tweens.add({ targets: gs, y: gs.y - 14, alpha: 0, duration: 700, onComplete: () => gs.destroy() });
      this.gemSpr = undefined;
      sfx("gem");
      return g.findGem();
    }
    if (t.kind === "chest") {
      if (g.lootChest(`${this.room.kind}-${this.room.island}`, CAVE_LOOT[this.room.island] ?? CAVE_LOOT[0])) {
        this.chestSpr?.setTexture("crate_open");
        sfx("chest");
      }
      return;
    }
    const def = NODES[t.node.kind as NodeKind];
    let dur = def.handTime;
    if (def.tool) dur = count(g.inventory, def.tool) ? def.toolTime : undefined;
    if (dur === undefined) return g.say(`You need a ${ITEMS[def.tool!].name.toLowerCase()} for that.`, "bad");
    this.work = { target: t, t: 0, dur: dur * g.perk("forage") };
  }

  update(_: number, deltaMs: number) {
    if (!this.ready) return;
    const dt = Math.min(0.25, (this.game.loop.rawDelta || deltaMs) / 1000);
    const g = useGame.getState();
    const hud = useHud.getState();
    if (!hud.sleep) g.tick(dt);
    this.moving = false;
    const room = this.room;
    setMood(hud.sleep ? "sleep" : room.kind === "cave" ? "cave" : "hut", g.weather);

    // Light: caves are dark all day; the hut dims at night and the lamp glows.
    const night = isNight(g.clock);
    const darkness = room.kind === "cave" ? 0.8 : night ? 0.62 : 0;
    this.dark.clear();
    this.dark.setVisible(darkness > 0);
    if (darkness > 0) {
      this.dark.fill(room.kind === "cave" ? 0x08070a : hex(COL.night), darkness);
      const flick = 1 + Math.sin(this.time.now / 110) * 0.04;
      // A wide torch-like pool around the castaway, brightest in the middle.
      this.dark.erase("light_80", this.player.x - 80 * flick, this.player.y - 12 - 80 * flick);
      this.dark.erase("light_48", this.player.x - 48, this.player.y - 12 - 48);
      for (const c of room.crystals) this.dark.erase("light_48", c.x * T + 8 - 48, c.y * T + 4 - 48);
      for (const n of room.nodes) if (n.kind === "mushroom" && (g.depleted[n.id] ?? 0) <= Date.now()) this.dark.erase("light_24", n.x * T + 8 - 24, n.y * T + 10 - 24);
      this.dark.erase("light_80", room.exit.x * T + 8 - 80, room.exit.y * T + 14 - 80);
      const lampF = room.furniture.find((f) => f.kind === "lamp");
      if (lampF) this.dark.erase("light_80", lampF.x * T + 8 - 80, lampF.y * T + 8 - 80);
    }
    const lampSpr = this.sprites.get("f-lamp");
    if (lampSpr) (lampSpr as Phaser.GameObjects.Image).setTexture(Math.floor(this.time.now / 300) % 2 ? "lamp_1" : "lamp_0");
    const life = currentProfile().life;
    for (const b of this.bats) b.spr.setVisible(life);
    if (this.time.now - this.fpsAt > 500) {
      this.fpsAt = this.time.now;
      hud.setFps(Math.round(this.game.loop.actualFps));
    }
    for (const b of this.bats) {
      b.ph += dt * 1.6;
      b.spr.setPosition(b.cx + Math.cos(b.ph) * b.r, b.cy + Math.sin(b.ph * 1.7) * b.r * 0.4).setFlipX(Math.sin(b.ph) > 0);
    }
    if (this.gemSpr) {
      const d = Math.hypot(this.gemSpr.x - this.player.x, this.gemSpr.y - this.player.y);
      this.gemSpr.setAlpha(Math.max(0, Math.min(1, (64 - d) / 36)));
    }
    // Regrowth of mushrooms and rocks.
    for (const n of room.nodes) {
      const spr = this.sprites.get(n.id);
      if (spr && !spr.visible && (g.depleted[n.id] ?? 0) <= Date.now()) {
        spr.setVisible(true);
        if (n.kind !== "mushroom") this.solid.add(`${n.x},${n.y}`);
      }
    }

    const busy = g.screen !== "play" || g.panel !== null || hud.sleep !== null || this.leaving;
    const k = this.keys;
    if (this.work) {
      const moving = k.W.isDown || k.A.isDown || k.S.isDown || k.D.isDown || k.UP.isDown || k.DOWN.isDown || k.LEFT.isDown || k.RIGHT.isDown || hud.stick.x !== 0 || hud.stick.y !== 0;
      if (moving || busy) {
        this.work = null;
        hud.setProgress(null);
      } else {
        this.work.t += dt;
        hud.setProgress(Math.min(1, this.work.t / this.work.dur));
        this.player.play(`work_${this.facing}`, true);
        this.workT += dt;
        if (this.workT > 0.42) {
          this.workT = 0;
          sfx(this.work.target.kind === "node" && this.work.target.node.kind === "mushroom" ? "rustle" : "rock");
        }
        if (this.work.t >= this.work.dur) {
          const t = this.work.target;
          this.work = null;
          hud.setProgress(null);
          if (t.kind === "node") {
            const n = t.node;
            g.harvest(n.id, n.kind as NodeKind);
            sfx("pickup");
            this.chips.setTexture(n.kind === "mushroom" ? "chip_leaf" : "chip_stone");
            this.chips.explode(7, n.x * T + 8, n.y * T + 8);
            this.sprites.get(n.id)?.setVisible(false);
            this.solid.delete(`${n.x},${n.y}`);
          }
        }
      }
      this.syncPlayer();
      return;
    }
    if (busy) {
      this.player.anims.stop();
      hud.setPrompt(null);
      this.seenActs = hud.acts;
      this.syncPlayer();
      return;
    }

    let vx = (k.D.isDown || k.RIGHT.isDown ? 1 : 0) - (k.A.isDown || k.LEFT.isDown ? 1 : 0) + hud.stick.x;
    let vy = (k.S.isDown || k.DOWN.isDown ? 1 : 0) - (k.W.isDown || k.UP.isDown ? 1 : 0) + hud.stick.y;
    vx = Math.max(-1, Math.min(1, vx));
    vy = Math.max(-1, Math.min(1, vy));
    const mag = Math.hypot(vx, vy);
    if (mag > 1) {
      vx /= mag;
      vy /= mag;
    }
    const foot = (x: number, y: number) => !this.blocked(x - 4, y - 2) && !this.blocked(x + 4, y - 2);
    const dist = SPEED * dt;
    const steps = Math.max(1, Math.ceil(dist / 3));
    for (let i = 0; i < steps; i++) {
      const nx = this.player.x + (vx * dist) / steps;
      const ny = this.player.y + (vy * dist) / steps;
      if (vx && foot(nx, this.player.y)) this.player.x = nx;
      if (vy && foot(this.player.x, ny)) this.player.y = ny;
    }
    this.moving = !!(vx || vy);
    if (this.moving) this.walkPhase = (this.walkPhase + dt * 1.9) % 1;
    if (vx || vy) {
      this.stepT += dt;
      if (this.stepT > 0.3) {
        this.stepT = 0;
        sfx(room.kind === "cave" ? "step_stone" : "step_wood");
      }
      if (Math.abs(vx) > Math.abs(vy)) {
        this.facing = "side";
        this.flip = vx < 0;
      } else this.facing = vy > 0 ? "down" : "up";
      this.player.play(`walk_${this.facing}`, true);
    } else {
      this.player.anims.stop();
      this.player.setTexture(`player_${this.facing}_0`);
    }
    this.syncPlayer();

    // Walking down into the entrance takes you out.
    if (vy > 0 && this.tileAt(this.player.x, this.player.y - 2).t === R.Exit) return this.leave();

    const t = this.target();
    hud.setPrompt(this.promptFor(t));
    hud.setAtDock(false);
    if (t && t.kind !== "exit" && t.kind !== "bed") {
      const p = t.kind === "node" ? { x: t.node.x * T + 8, y: t.node.y * T + 8 } : t.kind === "chest" && room.chest ? { x: room.chest.x * T + 8, y: room.chest.y * T + 8 } : this.gemSpr ? { x: this.gemSpr.x, y: this.gemSpr.y - 6 } : this.facingPoint();
      this.marker.setPosition(p.x, p.y).setVisible(true);
    } else this.marker.setVisible(false);
    const tap = hud.acts !== this.seenActs;
    this.seenActs = hud.acts;
    if (t && (Phaser.Input.Keyboard.JustDown(k.E) || Phaser.Input.Keyboard.JustDown(k.SPACE) || tap)) this.act(t);
  }

  private syncPlayer() {
    this.player.setFlipX(this.facing === "side" && this.flip);
    this.player.setDepth(100 + this.player.y);
    this.shadow.setPosition(this.player.x + 1, this.player.y - 1);
    const inv = useGame.getState().inventory;
    let tool: ToolKey | null;
    let mode: "carry" | "walk" | "swing" = "carry";
    let phase = this.walkPhase;
    if (this.work && this.work.target.kind === "node") {
      tool = toolFor(this.work.target.node.kind, inv);
      if (tool) this.held = tool;
      mode = "swing";
      phase = (this.work.t % 0.42) / 0.42;
    } else {
      if (this.held && !count(inv, this.held)) this.held = null;
      tool = this.held ?? (count(inv, "pickaxe") ? "pickaxe" : null);
      mode = this.moving ? "walk" : "carry";
    }
    if (!tool) return void this.tool.setVisible(false);
    if (this.tool.texture.key !== `tool_${tool}`) this.tool.setTexture(`tool_${tool}`);
    this.tool.setVisible(true);
    poseTool(this.tool, this.player, this.facing, this.flip, mode, phase);
  }
}
