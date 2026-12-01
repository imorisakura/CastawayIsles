import * as Phaser from "phaser";
import { getArt, islandArt, islandIsReady, islandThumb, loadIsland } from "./art";
import { FONT, hex, registerArt, viewZoom } from "./sceneKit";
import { setMood, sfx } from "./audio";
import { poseTool, toolFor, type ToolKey } from "./heldTool";
import { currentProfile } from "./settings";
import { CRAB, DAY_SECONDS, ISLANDS, ITEMS, NODES, type NodeKind } from "./data";
import { COL, hash } from "./gfx/core";
import { WATER_FRAMES, paintClouds, paintSeaTile } from "./gfx/terrain";
import { SHADOW_GAP } from "./gfx/sprites";
import { useHud } from "./hud";
import { count, isNight, useGame } from "./store";
import { MAP_H, MAP_W, T, TILE, getIsland, hutTiles, outcropTiles, walkable, type WorldNode } from "./world";
import { InteriorScene } from "./interiorScene";

const SPEED = 62;

/** Where the castaway stands, kept so a graphics change can restart the canvas without moving them. */
let lastPos: { island: number; x: number; y: number } | null = null;
export const lastPlayerPos = () => lastPos;
const BOAT_KEYS = ["", "raft", "sailboat", "outrigger"];
type Target =
  | { kind: "node"; node: WorldNode }
  | { kind: "dock" }
  | { kind: "trader" }
  | { kind: "fire" }
  | { kind: "crab"; crab: Crab }
  | { kind: "fish"; fish: Fish }
  | { kind: "dig" }
  | { kind: "hut" }
  | { kind: "gem" }
  | { kind: "summit" }
  | { kind: "cave" };

interface Crab {
  spr: Phaser.GameObjects.Sprite;
  shadow: Phaser.GameObjects.Image;
  hp: number;
  angry: boolean;
  cd: number;
  goal: { x: number; y: number };
  respawnAt: number;
}

interface Fish {
  spr: Phaser.GameObjects.Sprite;
  goal: { x: number; y: number };
  flee: number;
  respawnAt: number;
}

export class IslandScene extends Phaser.Scene {
  private player!: Phaser.GameObjects.Sprite;
  private playerShadow!: Phaser.GameObjects.Image;
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private seenActs = useHud.getState().acts;
  private seenFires = useHud.getState().fires;
  private facing: "down" | "up" | "side" = "down";
  private flip = false;
  private nodes: WorldNode[] = [];
  private nodeSprites = new Map<string, Phaser.GameObjects.Image | Phaser.GameObjects.Sprite>();
  private palms: { img: Phaser.GameObjects.Image; v: number; phase: number; node: WorldNode }[] = [];
  private solid = new Set<string>();
  private water!: Phaser.GameObjects.Image;
  private waterFrame = 0;
  private dark!: Phaser.GameObjects.RenderTexture;
  private dusk!: Phaser.GameObjects.Rectangle;
  private marker!: Phaser.GameObjects.Sprite;
  private work: null | { target: Target; t: number; dur: number } = null;
  private boat?: Phaser.GameObjects.Image;
  private fires: { x: number; y: number }[] = [];
  private beacon?: { spr: Phaser.GameObjects.Sprite | Phaser.GameObjects.Image; node: WorldNode };
  private digSpr?: Phaser.GameObjects.Image;
  private crabs: Crab[] = [];
  private fish: Fish[] = [];
  private rain!: Phaser.GameObjects.Particles.ParticleEmitter;
  private flies!: Phaser.GameObjects.Particles.ParticleEmitter;
  private chips!: Phaser.GameObjects.Particles.ParticleEmitter;
  private gulls: { spr: Phaser.GameObjects.Sprite; shadow: Phaser.GameObjects.Image; vx: number }[] = [];
  private lastStep = { x: 0, y: 0 };
  private stepT = 0;
  private workT = 0;
  /** The tool in the castaway's hand, and a one-shot strike animation. */
  private tool!: Phaser.GameObjects.Image;
  private held: ToolKey | null = null;
  private strikeAnim: { tool: ToolKey; start: number; dur: number } | null = null;
  private moving = false;
  private walkPhase = 0;
  private fpsAt = 0;
  private shadowsOn = true;
  private attackCd = 0;
  private islandId = -1;
  private unsub?: () => void;
  private ready = false;
  private shadows = new Map<string, Phaser.GameObjects.Image>();
  private decor: { img: Phaser.GameObjects.Image; kind: string; v: number; phase: number }[] = [];
  private hutSpr!: Phaser.GameObjects.Image;
  private grade!: Phaser.GameObjects.Rectangle;
  private clouds!: Phaser.GameObjects.TileSprite;
  private gemSpr?: Phaser.GameObjects.Sprite;
  private summitSeen = false;

  constructor() {
    super("island");
  }

  create() {
    this.ready = false;
    registerArt(this);
    const g = useGame.getState();
    this.islandId = g.island;
    // Bigger islands are painted in the background; show a note until this one is ready.
    if (!islandIsReady(g.island)) {
      const cam = this.cameras.main;
      cam.setZoom(1).setBackgroundColor(COL.abyss);
      this.add
        .text(cam.width / 2, cam.height / 2, `Charting ${ISLANDS[g.island].name}…`, { fontFamily: FONT, fontSize: "20px", color: COL.flowerW })
        .setOrigin(0.5);
      loadIsland(g.island).then(() => this.scene.isActive() && this.scene.restart());
      return;
    }
    const island = getIsland(g.island);
    const W = MAP_W * TILE;
    const H = MAP_H * TILE;
    this.nodeSprites.clear();
    this.shadows.clear();
    this.decor = [];
    this.palms = [];
    this.solid.clear();
    this.fires = [];
    this.crabs = [];
    this.fish = [];
    this.gulls = [];
    this.work = null;

    // Ground and moving water, painted per pixel for this island.
    const art = islandArt(g.island);
    const gk = `ground_${g.island}`;
    if (!this.textures.exists(gk)) {
      this.textures.addCanvas(gk, art.ground);
      art.frames.forEach((c, i) => this.textures.addCanvas(`water_${g.island}_${i}`, c));
    }
    this.add.image(0, 0, gk).setOrigin(0).setDepth(0);
    this.water = this.add.image(0, 0, `water_${g.island}_0`).setOrigin(0).setDepth(1);

    // The hut, a short walk from the dock.
    const hx = island.hut.x * TILE + 8;
    const hy = island.hut.y * TILE + 16;
    this.addShadow("hut", "hut", hx, hy);
    this.hutSpr = this.add.image(hx, hy, "hut").setOrigin(0.5, 1).setDepth(100 + hy);
    for (const t of hutTiles(island.hut)) this.solid.add(t);

    // Signpost at the trailhead, cairn at the summit.
    if (island.trailhead) {
      const tx = island.trailhead.x * TILE + 4;
      const ty = island.trailhead.y * TILE + 12;
      this.addShadow("signpost", "signpost", tx, ty);
      this.add.image(tx, ty, "signpost").setOrigin(0.5, 1).setDepth(100 + ty);
    }
    this.summitSeen = false;
    if (island.summit) {
      const sx = island.summit.x * TILE + 8;
      const sy = island.summit.y * TILE + 12;
      this.addShadow("cairn", "cairn_0", sx, sy);
      this.add.sprite(sx, sy, "cairn_0").setOrigin(0.5, 1).setDepth(100 + sy).play("cairn_flag");
    }

    // The cave mouth: in the mountain's foot, or a free-standing outcrop. The gem waits inside.
    this.gemSpr?.destroy();
    this.gemSpr = undefined;
    if (island.cave && island.outcrop) {
      const ox = island.cave.x * TILE + 8;
      const oy = island.cave.y * TILE + 3;
      this.addShadow("outcrop", "outcrop", ox, oy);
      this.add.image(ox, oy, "outcrop").setOrigin(0.5, 1).setDepth(100 + oy);
      for (const t of outcropTiles(island.cave)) this.solid.add(t);
    }

    // Undergrowth the player walks through.
    for (const d of island.decor) {
      const v = Math.floor(hash(d.x, d.y, 5) * 3);
      const key = d.kind === "fern" ? `fern_${v}` : d.kind === "pebbles" ? `pebbles_${v}` : `${d.kind}_${v}_0`;
      const img = this.add.image(d.x, d.y, key).setOrigin(0.5, 1).setDepth(100 + d.y - 2);
      if (d.kind === "tallgrass" || d.kind === "beachgrass") this.decor.push({ img, kind: d.kind, v, phase: hash(d.x, d.y, 8) * 2 });
    }

    // Resource nodes, the beacon, and crates the last storm washed up.
    const washed = g.washed.filter((w) => w.island === g.island).map((w) => ({ id: w.id, kind: "crate" as const, x: w.x, y: w.y }));
    this.nodes = [...island.nodes, ...washed];
    for (const n of this.nodes) this.addNode(n);

    // Buried treasure
    if (!g.dug.includes(g.island)) {
      this.digSpr = this.add.image(island.dig.x * TILE + 8, island.dig.y * TILE + 12, "dig_spot").setOrigin(0.5, 1).setDepth(50 + island.dig.y * TILE);
    }

    // Dock: the player's boat on the left, Marlo's market boat on the right.
    const d = island.dockEnd;
    this.add.sprite(d.x * TILE + 40, d.y * TILE + 26, "trader_0").setOrigin(0.5, 1).setDepth(60 + d.y * TILE + 26).play("trader");
    this.refreshBoat();

    for (const f of g.campfires.filter((c) => c.island === g.island)) this.addFire(f.x, f.y);

    // Player
    this.playerShadow = this.add.image(0, 0, "shadow_12").setAlpha(0.28).setDepth(2);
    this.tool = this.add.image(0, 0, "tool_stone_axe").setOrigin(0.5, 1).setVisible(false);
    this.strikeAnim = null;
    this.player = this.add.sprite(island.spawn.x * TILE + 8, island.spawn.y * TILE + 14, "player_down_0").setOrigin(0.5, 1);
    this.marker = this.add.sprite(0, 0, "marker_0").setDepth(9000).setVisible(false).play("marker");
    // Coming back out of a room: stand at its doorway, facing away from it.
    const resume = useHud.getState().resume;
    if (resume && resume.island === g.island) {
      this.player.setPosition(resume.x, resume.y);
      useHud.getState().setResume(null);
    }
    const back = useHud.getState().returnTo;
    if (back && back.island === g.island) {
      const door = back.place === "hut" ? { x: island.hut.x, y: island.hut.y + 1 } : island.cave ? { x: island.cave.x, y: island.cave.y + 1 } : island.spawn;
      this.player.setPosition(door.x * TILE + 8, door.y * TILE + 14);
      this.facing = "down";
      useHud.getState().setReturnTo(null);
      this.cameras.main.fadeIn(400, 7, 9, 13);
    }

    // Wildlife
    for (let i = 0; i < ISLANDS[g.island].crabs; i++) this.spawnCrab(true);
    for (let i = 0; i < ISLANDS[g.island].fish && island.shallows.length; i++) this.spawnFish();
    for (let i = 0; i < 2; i++) {
      const spr = this.add.sprite(-40, 0, "gull_0").setDepth(9500).play("gull_fly");
      const shadow = this.add.image(-40, 0, "shadow_8").setAlpha(0.2).setDepth(3);
      this.gulls.push({ spr, shadow, vx: 0 });
    }

    // Particles: chips when working, rain, fireflies.
    this.chips = this.add.particles(0, 0, "chip_wood", {
      speed: { min: 25, max: 70 },
      angle: { min: 200, max: 340 },
      gravityY: 220,
      lifespan: 520,
      emitting: false,
    }).setDepth(9100);
    this.rain = this.add.particles(0, 0, "drop", {
      x: { min: 0, max: 700 },
      y: -10,
      speedY: { min: 250, max: 300 },
      speedX: -60,
      lifespan: 900,
      quantity: 5,
      frequency: 30,
      alpha: 0.75,
      emitting: false,
    }).setDepth(9400);
    this.flies = this.add.particles(0, 0, "firefly", {
      x: { min: -160, max: 160 },
      y: { min: -110, max: 110 },
      speed: { min: 2, max: 9 },
      lifespan: 2600,
      alpha: { start: 0, end: 0, ease: (t: number) => Math.sin(t * Math.PI) },
      frequency: 220,
      emitting: false,
    }).setDepth(9300);

    // Night: a dark layer with light cut out around fires, the beacon and the player.
    if (!this.textures.exists("clouds")) this.textures.addCanvas("clouds", paintClouds());
    this.clouds = this.add.tileSprite(0, 0, W, H, "clouds").setOrigin(0).setDepth(9560).setTileScale(2).setAlpha(0.1);
    this.grade = this.add.rectangle(0, 0, W, H, 0xffffff, 1).setOrigin(0).setDepth(9570).setBlendMode(Phaser.BlendModes.MULTIPLY);
    this.dusk = this.add.rectangle(0, 0, W, H, hex(COL.sunset), 1).setOrigin(0).setDepth(9590).setAlpha(0);
    this.dark = this.add.renderTexture(0, 0, W, H).setOrigin(0).setDepth(9600);

    const cam = this.cameras.main;
    cam.setZoom(viewZoom(this.scale.width, this.scale.height)).setBounds(0, 0, W, H).startFollow(this.player, true, 0.14, 0.14).setRoundPixels(true);
    cam.setBackgroundColor(COL.abyss);
    this.scale.on("resize", this.onResize, this);

    const kb = this.input.keyboard!;
    this.keys = kb.addKeys("W,A,S,D,UP,DOWN,LEFT,RIGHT,E,SPACE,F") as Record<string, Phaser.Input.Keyboard.Key>;
    kb.addCapture("UP,DOWN,LEFT,RIGHT,SPACE");

    // Test hook, only with ?debug in the URL.
    if (typeof window !== "undefined" && new URLSearchParams(window.location.search).has("debug")) {
      (window as unknown as { __castaway: unknown }).__castaway = {
        game: useGame,
        hud: useHud,
        island: () => getIsland(this.islandId),
        teleport: (tx: number, ty: number) => this.player.setPosition(tx * TILE + 8, ty * TILE + 14),
        face: (dir: "down" | "up" | "side", left = false) => {
          this.facing = dir;
          this.flip = left;
        },
        crabs: () => this.crabs.map((c) => ({ x: c.spr.x, y: c.spr.y, hp: c.hp, alive: c.spr.visible })),
        fish: () => this.fish.map((f) => ({ x: f.spr.x, y: f.spr.y, alive: f.spr.visible })),
        moveCrab: (i: number, x: number, y: number) => this.crabs[i]?.spr.setPosition(x, y),
        moveFish: (i: number, x: number, y: number) => this.fish[i]?.spr.setPosition(x, y),
        player: () => ({ x: this.player.x, y: this.player.y }),
        gemAlpha: () => this.gemSpr?.alpha ?? null,
        tileAt: (tx: number, ty: number) => getIsland(this.islandId).tiles[ty]?.[tx],
        fps: () => this.game.loop.actualFps,
      };
    }

    this.unsub = useGame.subscribe((s, prev) => {
      if (s.boat !== prev.boat) this.refreshBoat();
      if (s.beaconLit !== prev.beaconLit && this.beacon) this.lightBeacon();
      if (s.campfires.length > prev.campfires.length) {
        const f = s.campfires[s.campfires.length - 1];
        if (f.island === this.islandId) this.addFire(f.x, f.y);
      }
      if (s.washed.length !== prev.washed.length) {
        for (const w of s.washed) {
          if (w.island !== this.islandId || this.nodeSprites.has(w.id)) continue;
          const n = { id: w.id, kind: "crate" as const, x: w.x, y: w.y };
          this.nodes.push(n);
          this.addNode(n);
        }
      }
      if (s.dug.includes(this.islandId) && !prev.dug.includes(this.islandId)) this.digSpr?.destroy();
      if (s.sailing && !prev.sailing) this.scene.start("sail");
      if (s.island !== this.islandId && !s.sailing) this.scene.restart();
    });
    this.ready = true;
    this.events.once("shutdown", () => {
      this.unsub?.();
      this.scale.off("resize", this.onResize, this);
      useHud.getState().setPrompt(null);
      useHud.getState().setProgress(null);
    });
  }

  private onResize(size: Phaser.Structs.Size) {
    this.cameras.main.setZoom(viewZoom(size.width, size.height));
  }

  /* ---------------------------------------------------------------- world */

  private variant(id: string, n: number) {
    let h = 0;
    for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
    return Math.abs(h) % n;
  }

  private nodeTexture(n: WorldNode, gone: boolean) {
    const v = this.variant(n.id, 3);
    switch (n.kind) {
      case "palm":
        return gone ? "palm_stump" : `palm_${v}_0`;
      case "bush":
        return gone ? `bush_bare_${v}` : `bush_${v}`;
      case "rock":
        return `rock_${v}`;
      case "ore":
        return `ore_${v}`;
      case "driftwood":
        return `driftwood_${v % 2}`;
      case "crate":
        return gone ? "crate_open" : "crate";
      case "spring":
        return "spring_0";
      case "beacon":
        return useGame.getState().beaconLit ? "beacon_lit_0" : "beacon_unlit";
      default:
        return n.kind;
    }
  }

  private isGone(n: WorldNode) {
    return (useGame.getState().depleted[n.id] ?? 0) > Date.now();
  }

  private addNode(n: WorldNode) {
    const gone = this.isGone(n);
    const x = n.x * TILE + 8;
    const y = n.y * TILE + 15;
    const tex = this.nodeTexture(n, gone);
    this.addShadow(n.id, tex, x, y);
    const spr = n.kind === "spring" ? this.add.sprite(x, y + 1, tex).play("spring") : this.add.image(x, y, tex);
    spr.setOrigin(0.5, 1).setDepth(100 + y);
    const hiddenWhenGone = n.kind === "rock" || n.kind === "ore" || n.kind === "driftwood";
    if (gone && hiddenWhenGone) {
      spr.setVisible(false);
      this.shadows.get(n.id)?.setVisible(false);
    }
    this.nodeSprites.set(n.id, spr);
    if (n.kind === "palm" && spr instanceof Phaser.GameObjects.Image) this.palms.push({ img: spr, v: this.variant(n.id, 3), phase: hash(n.x, n.y) * 3, node: n });
    if (n.kind === "beacon") {
      this.beacon = { spr, node: n };
      if (useGame.getState().beaconLit) this.lightBeacon();
    }
    if (n.kind !== "driftwood" && n.kind !== "spring" && !(gone && hiddenWhenGone)) this.solid.add(`${n.x},${n.y}`);
  }

  /** Fades out and steps into the island's cave or hut. */
  private entering = false;
  private enterRoom(kind: "cave" | "hut") {
    if (this.entering) return;
    this.entering = true;
    const g = useGame.getState();
    useHud.getState().setPrompt(null);
    sfx("door");
    this.cameras.main.fadeOut(350, 7, 9, 13);
    this.cameras.main.once("camerafadeoutcomplete", () => {
      this.entering = false;
      g.setInside({ kind, island: this.islandId });
      this.scene.start("interior");
    });
  }

  /** A cast shadow (sprite silhouette projected to the lower right) under a sprite's base. */
  private addShadow(id: string, tex: string, x: number, baseY: number) {
    if (!this.textures.exists(`${tex}_sh`)) return;
    const w = getArt(tex)!.width;
    const img = this.add.image(x - w / 2, baseY - (SHADOW_GAP[tex] ?? 0) - 1, `${tex}_sh`).setOrigin(0, 0).setAlpha(0.24).setDepth(2);
    this.shadows.get(id)?.destroy();
    this.shadows.set(id, img);
  }

  /** Swaps a node's texture and keeps its shadow in step. */
  private retexture(n: WorldNode, spr: Phaser.GameObjects.Image | Phaser.GameObjects.Sprite, key: string) {
    if (spr.texture.key === key) return;
    (spr as Phaser.GameObjects.Image).setTexture(key);
    const sh = this.shadows.get(n.id);
    if (sh && this.textures.exists(`${key}_sh`)) sh.setTexture(`${key}_sh`).setPosition(spr.x - getArt(key)!.width / 2, spr.y - (SHADOW_GAP[key] ?? 0) - 1);
    else if (sh && !this.textures.exists(`${key}_sh`)) sh.setVisible(false);
  }

  private lightBeacon() {
    if (!this.beacon) return;
    const { node } = this.beacon;
    this.beacon.spr.destroy();
    const spr = this.add.sprite(node.x * TILE + 8, node.y * TILE + 15, "beacon_lit_0").setOrigin(0.5, 1).setDepth(100 + node.y * TILE + 15).play("beacon_fire");
    this.beacon = { spr, node };
  }

  private refreshBoat() {
    const g = useGame.getState();
    const d = getIsland(this.islandId).dockEnd;
    this.boat?.destroy();
    this.boat = undefined;
    if (g.boat > 0) {
      const key = BOAT_KEYS[g.boat];
      const w = getArt(key)!.width;
      this.boat = this.add.image(d.x * TILE + 2 - w / 2, d.y * TILE + 22, key).setOrigin(0.5, 1).setDepth(60 + d.y * TILE + 22);
    }
  }

  private addFire(x: number, y: number) {
    this.add.image(x * TILE + 9, y * TILE + 14, "shadow_12").setAlpha(0.3).setDepth(2);
    this.add.sprite(x * TILE + 8, y * TILE + 16, "campfire_0").setOrigin(0.5, 1).setDepth(100 + y * TILE + 16).play("fire");
    this.fires.push({ x: x * TILE + 8, y: y * TILE + 10 });
    this.solid.add(`${x},${y}`);
  }

  private tileAt(px: number, py: number) {
    const tx = Math.floor(px / TILE);
    const ty = Math.floor(py / TILE);
    return { tx, ty, t: getIsland(this.islandId).tiles[ty]?.[tx] };
  }

  private blocked(px: number, py: number) {
    const { tx, ty, t } = this.tileAt(px, py);
    return !walkable(t) || this.solid.has(`${tx},${ty}`);
  }

  /* -------------------------------------------------------------- wildlife */

  private randomBeach() {
    const b = getIsland(this.islandId).beach;
    const p = b[Math.floor(Math.random() * b.length)];
    return p ? { x: p.x * TILE + 4 + Math.random() * 8, y: p.y * TILE + 6 + Math.random() * 6 } : null;
  }

  private spawnCrab(initial: boolean) {
    const at = this.randomBeach();
    if (!at) return;
    if (initial) {
      const spr = this.add.sprite(at.x, at.y, "crab_0").setOrigin(0.5, 1).play("crab_walk");
      const shadow = this.add.image(at.x, at.y, "shadow_12").setAlpha(0.25).setDepth(2);
      this.crabs.push({ spr, shadow, hp: CRAB.hp, angry: false, cd: 0, goal: at, respawnAt: 0 });
    }
  }

  private spawnFish() {
    const s = getIsland(this.islandId).shallows;
    const p = s[Math.floor(Math.random() * s.length)];
    const spr = this.add.sprite(p.x * TILE + 8, p.y * TILE + 8, "fish_0").setAlpha(0.7).setDepth(3).play("fish_swim");
    this.fish.push({ spr, goal: { x: spr.x, y: spr.y }, flee: 0, respawnAt: 0 });
  }

  private updateCrabs(dt: number, night: boolean) {
    const g = useGame.getState();
    const px = this.player.x;
    const py = this.player.y;
    for (const c of this.crabs) {
      if (!c.spr.visible) {
        if (Date.now() > c.respawnAt) {
          const at = this.randomBeach();
          if (at) {
            c.spr.setPosition(at.x, at.y).setVisible(true).play("crab_walk");
            c.hp = CRAB.hp;
            c.angry = false;
            c.shadow.setVisible(true);
          }
        }
        continue;
      }
      c.cd = Math.max(0, c.cd - dt);
      const d = Math.hypot(px - c.spr.x, py - c.spr.y);
      const hunting = (c.angry || night) && d < CRAB.sight && g.screen === "play" && !g.sailing && !useHud.getState().sleep;
      let goal = c.goal;
      if (hunting) goal = { x: px, y: py };
      else if (Math.hypot(goal.x - c.spr.x, goal.y - c.spr.y) < 2 || Math.random() < 0.004) {
        const a = Math.random() * Math.PI * 2;
        c.goal = goal = { x: c.spr.x + Math.cos(a) * 30, y: c.spr.y + Math.sin(a) * 14 };
      }
      const speed = hunting ? CRAB.speed : 12;
      const dx = goal.x - c.spr.x;
      const dy = goal.y - c.spr.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = c.spr.x + (dx / len) * speed * dt;
      const ny = c.spr.y + (dy / len) * speed * dt;
      const t = this.tileAt(nx, ny - 2).t;
      if (walkable(t) && t !== T.Dock && !this.solid.has(`${Math.floor(nx / TILE)},${Math.floor((ny - 2) / TILE)}`)) c.spr.setPosition(nx, ny);
      else c.goal = { x: c.spr.x, y: c.spr.y };
      const anim = hunting ? "crab_angry" : "crab_walk";
      if (c.spr.anims.currentAnim?.key !== anim) c.spr.play(anim);
      c.spr.setDepth(100 + c.spr.y);
      c.shadow.setPosition(c.spr.x + 1, c.spr.y - 1);
      if (hunting && d < 9 && c.cd === 0 && !this.work) {
        c.cd = CRAB.cooldown;
        const dmg = night ? CRAB.damageNight : CRAB.damageDay;
        g.hurt(dmg, `A crab pinches you. Health -${dmg}.`);
        sfx("hurt");
        useHud.getState().setHurt();
        this.cameras.main.shake(120, 0.006);
        this.player.setTintFill(hex(COL.coral));
        this.time.delayedCall(90, () => this.player.clearTint());
        const kx = px + ((px - c.spr.x) / (d || 1)) * 8;
        const ky = py + ((py - c.spr.y) / (d || 1)) * 8;
        if (!this.blocked(kx, ky - 2)) this.player.setPosition(kx, ky);
      }
    }
  }

  private updateFish(dt: number) {
    const shallows = getIsland(this.islandId).shallows;
    for (const f of this.fish) {
      if (!f.spr.visible) {
        if (Date.now() > f.respawnAt) {
          const p = shallows[Math.floor(Math.random() * shallows.length)];
          f.spr.setPosition(p.x * TILE + 8, p.y * TILE + 8).setVisible(true);
        }
        continue;
      }
      f.flee = Math.max(0, f.flee - dt);
      if (Math.hypot(f.goal.x - f.spr.x, f.goal.y - f.spr.y) < 2 || Math.random() < 0.006) {
        const p = shallows[Math.floor(Math.random() * shallows.length)];
        const near = Math.hypot(p.x * TILE - f.spr.x, p.y * TILE - f.spr.y) < 80 || f.flee > 0;
        if (near) f.goal = { x: p.x * TILE + 4 + Math.random() * 8, y: p.y * TILE + 4 + Math.random() * 8 };
      }
      const dx = f.goal.x - f.spr.x;
      const dy = f.goal.y - f.spr.y;
      const len = Math.hypot(dx, dy) || 1;
      const sp = f.flee > 0 ? 60 : 10;
      f.spr.setPosition(f.spr.x + (dx / len) * sp * dt, f.spr.y + (dy / len) * sp * dt);
      f.spr.setFlipX(dx > 0);
    }
  }

  private updateGulls(dt: number, night: boolean) {
    const cam = this.cameras.main.worldView;
    for (const gl of this.gulls) {
      if (gl.spr.x < cam.x - 60 || gl.spr.x > cam.right + 60 || gl.vx === 0) {
        if (night || Math.random() > 0.004) {
          gl.spr.setVisible(false);
          gl.shadow.setVisible(false);
          continue;
        }
        const ltr = Math.random() < 0.5;
        gl.vx = ltr ? 34 : -34;
        gl.spr.setPosition(ltr ? cam.x - 40 : cam.right + 40, cam.y + 20 + Math.random() * cam.height * 0.6).setFlipX(!ltr).setVisible(true);
        gl.shadow.setVisible(true);
      }
      gl.spr.x += gl.vx * dt;
      gl.spr.y += Math.sin(this.time.now / 300) * 0.15;
      gl.shadow.setPosition(gl.spr.x + 6, gl.spr.y + 34);
    }
  }

  /* ------------------------------------------------------------- feedback */

  private popText(text: string, x: number, y: number, color: string = COL.flowerW) {
    const t = this.add
      .text(x, y, text, { fontFamily: FONT, fontSize: "7px", color, resolution: 4, stroke: COL.ink, strokeThickness: 2 })
      .setOrigin(0.5, 1)
      .setDepth(9800);
    this.tweens.add({ targets: t, y: y - 14, alpha: 0, duration: 1100, ease: "Quad.easeOut", onComplete: () => t.destroy() });
  }

  private burst(tex: string, x: number, y: number, n = 6) {
    this.chips.setTexture(tex);
    this.chips.explode(n, x, y);
  }

  /* --------------------------------------------------------------- targets */

  private facingPoint(reach = 10) {
    const px = this.player.x;
    const py = this.player.y - 4;
    return {
      x: px + (this.facing === "side" ? (this.flip ? -reach : reach) : 0),
      y: py + (this.facing === "down" ? reach : this.facing === "up" ? -reach : 0),
    };
  }

  private target(): Target | null {
    const g = useGame.getState();
    const island = getIsland(this.islandId);
    const f = this.facingPoint();
    for (const c of this.crabs) {
      if (c.spr.visible && Math.hypot(c.spr.x - f.x, c.spr.y - 3 - f.y) < 16) return { kind: "crab", crab: c };
    }
    let best: WorldNode | null = null;
    let bestD = 18;
    for (const n of this.nodes) {
      if (this.isGone(n) && n.kind !== "beacon") continue;
      const d = Math.hypot(n.x * TILE + 8 - f.x, n.y * TILE + 10 - f.y);
      if (d < bestD) {
        bestD = d;
        best = n;
      }
    }
    if (best) return { kind: "node", node: best };
    if (!g.dug.includes(this.islandId) && Math.hypot(island.dig.x * TILE + 8 - f.x, island.dig.y * TILE + 8 - f.y) < 16) return { kind: "dig" };
    for (const fire of g.campfires.filter((c) => c.island === this.islandId)) {
      if (Math.hypot(fire.x * TILE + 8 - f.x, fire.y * TILE + 10 - f.y) < 18) return { kind: "fire" };
    }
    const far = this.facingPoint(20);
    for (const fish of this.fish) {
      if (fish.spr.visible && Math.hypot(fish.spr.x - far.x, fish.spr.y - far.y) < 18) return { kind: "fish", fish };
    }
    if (this.gemSpr && Math.hypot(this.gemSpr.x - this.player.x, this.gemSpr.y - this.player.y) < 21) return { kind: "gem" };
    if (island.cave && Math.hypot(island.cave.x * TILE + 8 - this.player.x, island.cave.y * TILE + (island.outcrop ? 8 : 14) - this.player.y) < (island.outcrop ? 26 : 18)) return { kind: "cave" };
    if (Math.hypot(island.hut.x * TILE + 8 - this.player.x, (island.hut.y + 1) * TILE + 6 - this.player.y) < 13) return { kind: "hut" };
    if (island.summit && Math.hypot(island.summit.x * TILE + 8 - this.player.x, island.summit.y * TILE + 12 - this.player.y) < 30) return { kind: "summit" };
    const d = island.dockEnd;
    const px = this.player.x;
    const py = this.player.y - 4;
    if (Math.abs(px - (d.x * TILE + 8)) < 12 && Math.abs(py - d.y * TILE) < 22) {
      return this.facing === "side" && !this.flip ? { kind: "trader" } : { kind: "dock" };
    }
    return null;
  }

  private promptFor(t: Target | null): string | null {
    const g = useGame.getState();
    if (!t) return null;
    const has = (i: Parameters<typeof count>[1]) => count(g.inventory, i) > 0;
    switch (t.kind) {
      case "dock":
        return g.boat ? "E: Board your boat and open the sea chart" : "E: Open the sea chart (build a raft to sail)";
      case "trader":
        return "E: Trade with Marlo (RLO shop)";
      case "fire":
        return isNight(g.clock) ? "E: Rest by the fire until dawn" : "E: Rest by the fire (sleeps until dawn)";
      case "crab":
        return `E: Strike the crab${has("fishing_spear") || has("stone_axe") || has("steel_axe") ? "" : " (bare hands)"}`;
      case "fish":
        return has("fishing_spear") ? "E: Spear the fish" : "Fish: needs a fishing spear";
      case "dig":
        return has("shovel") ? "E: Dig up what is buried here" : "Something is buried here: needs a shovel";
      case "gem":
        return "E: Pick up the hidden gem";
      case "summit":
        return this.summitSeen ? "The summit of " + ISLANDS[this.islandId].name : "E: Take in the view from the summit";
      case "hut":
        return "E: Go inside the hut";
      case "cave":
        return "E: Enter the cave";
    }
    const n = t.node;
    if (n.kind === "beacon") return g.beaconLit ? "The beacon is lit" : "E: Light the beacon (10 wood, 2 sailcloth)";
    const def = NODES[n.kind as NodeKind];
    if (def.drink) return `E: Drink from the ${def.label.toLowerCase()}`;
    if (def.tool && !has(def.tool) && !(def.bestTool && has(def.bestTool))) return `${def.label}: needs a ${ITEMS[def.tool].name.toLowerCase()}`;
    return `E: ${n.kind === "palm" ? "Chop" : n.kind === "rock" || n.kind === "ore" ? "Break" : n.kind === "crate" ? "Open" : "Gather"} ${def.label.toLowerCase()}`;
  }

  private act(t: Target) {
    const g = useGame.getState();
    const has = (i: Parameters<typeof count>[1]) => count(g.inventory, i) > 0;
    switch (t.kind) {
      case "dock":
        return g.setPanel("chart");
      case "trader":
        return g.setPanel("shop");
      case "fire":
        return useHud.getState().startSleep("fire");
      case "hut":
        return this.enterRoom("hut");
      case "cave":
        return this.enterRoom("cave");
      case "summit":
        if (this.summitSeen) return;
        this.summitSeen = true;
        this.popText("Summit!", this.player.x, this.player.y - 26, COL.flame);
        this.cameras.main.zoomTo(Math.max(1, this.cameras.main.zoom - 1), 900, "Sine.easeInOut", false, (_c: Phaser.Cameras.Scene2D.Camera, progress: number) => {
          if (progress === 1) this.time.delayedCall(2200, () => this.cameras.main.zoomTo(viewZoom(this.scale.width, this.scale.height), 900, "Sine.easeInOut"));
        });
        sfx("fanfare");
        return g.reachSummit();
      case "gem": {
        const gs = this.gemSpr;
        if (!gs) return;
        this.burst("splash", gs.x, gs.y - 6, 14);
        this.popText("Hidden gem!", gs.x, gs.y - 16, COL.lagoonLight);
        this.tweens.add({ targets: gs, y: gs.y - 14, alpha: 0, duration: 700, onComplete: () => gs.destroy() });
        this.gemSpr = undefined;
        sfx("gem");
        return g.findGem();
      }
      case "crab":
        return this.strike(t.crab);
      case "fish":
        if (!has("fishing_spear")) return g.say("You need a fishing spear for that.", "bad");
        this.work = { target: t, t: 0, dur: 0.55 };
        return;
      case "dig":
        if (!has("shovel")) return g.say("You need a shovel to dig.", "bad");
        this.work = { target: t, t: 0, dur: 2.4 * g.perk("forage") };
        return;
    }
    const n = t.node;
    if (n.kind === "beacon") {
      if (!g.beaconLit) g.setPanel("craft");
      return;
    }
    const def = NODES[n.kind as NodeKind];
    let dur = def.handTime;
    if (def.bestTool && has(def.bestTool)) dur = def.bestTime;
    else if (def.tool) dur = has(def.tool) ? def.toolTime : undefined;
    if (dur === undefined) return g.say(`You need a ${ITEMS[def.tool!].name.toLowerCase()} for that.`, "bad");
    if (g.stats.energy < 3) return g.say("Too tired. Eat, then rest by a campfire.", "bad");
    this.work = { target: t, t: 0, dur: dur * g.perk("forage") };
  }

  private strike(c: Crab) {
    if (this.attackCd > 0) return;
    const g = useGame.getState();
    this.attackCd = 0.45;
    const armed = count(g.inventory, "fishing_spear") || count(g.inventory, "steel_axe") || count(g.inventory, "stone_axe");
    const weapon = toolFor("crab", g.inventory);
    if (weapon) {
      this.held = weapon;
      this.strikeAnim = { tool: weapon, start: this.time.now, dur: 320 };
    }
    c.hp -= armed ? 2 : 1;
    sfx("whoosh");
    sfx("hit");
    c.angry = true;
    this.player.play(`work_${this.facing}`, true);
    c.spr.setTintFill(hex(COL.white));
    this.time.delayedCall(80, () => c.spr.clearTint());
    const d = Math.hypot(c.spr.x - this.player.x, c.spr.y - this.player.y) || 1;
    c.spr.x += ((c.spr.x - this.player.x) / d) * 6;
    c.spr.y += ((c.spr.y - this.player.y) / d) * 6;
    if (c.hp <= 0) {
      this.burst("chip_berry", c.spr.x, c.spr.y - 4, 8);
      this.popText("+1 crab meat", c.spr.x, c.spr.y - 10);
      c.spr.setVisible(false);
      c.shadow.setVisible(false);
      c.respawnAt = Date.now() + CRAB.respawn * 1000;
      sfx("pop");
      g.crabDefeated();
    }
  }

  private finishWork(t: Target) {
    const g = useGame.getState();
    if (t.kind === "fish") {
      const f = t.fish;
      const ok = f.spr.visible && Math.random() < 0.65;
      this.burst("splash", f.spr.x, f.spr.y, 8);
      if (ok) {
        f.spr.setVisible(false);
        f.respawnAt = Date.now() + 40_000;
        this.popText("+1 raw fish", f.spr.x, f.spr.y - 6);
      } else f.flee = 2;
      sfx("splash");
      if (ok) sfx("pickup");
      g.catchFish(ok);
      return;
    }
    if (t.kind === "dig") {
      const isl = getIsland(this.islandId);
      const x = isl.dig.x * TILE + 8;
      const y = isl.dig.y * TILE + 12;
      this.burst("sand_puff", x, y - 2, 12);
      const chest = this.add.image(x, y, "chest").setOrigin(0.5, 1).setDepth(100 + y);
      this.tweens.add({ targets: chest, y: y - 8, duration: 300, yoyo: true, hold: 900, onComplete: () => this.tweens.add({ targets: chest, alpha: 0, duration: 400, onComplete: () => chest.destroy() }) });
      this.popText("Sea chest!", x, y - 14, COL.flame);
      sfx("chest");
      g.digTreasure();
      return;
    }
    if (t.kind !== "node" || t.node.kind === "beacon") return;
    const n = t.node;
    const kind = n.kind as NodeKind;
    const before = { ...g.inventory };
    g.harvest(n.id, kind);
    sfx(NODES[kind].drink ? "drink" : "pickup");
    const after = useGame.getState().inventory;
    const got = (Object.keys(after) as (keyof typeof after)[]).filter((k) => (after[k] ?? 0) > (before[k] ?? 0)).map((k) => `+${(after[k] ?? 0) - (before[k] ?? 0)} ${ITEMS[k].name.toLowerCase()}`);
    const x = n.x * TILE + 8;
    const y = n.y * TILE + 8;
    if (got.length) this.popText(got.slice(0, 2).join("  "), this.player.x, this.player.y - 26);
    const chip = kind === "palm" ? "chip_leaf" : kind === "rock" || kind === "ore" ? "chip_stone" : kind === "bush" ? "chip_berry" : kind === "spring" ? "splash" : "chip_wood";
    this.burst(chip, x, kind === "palm" ? y - 20 : y, kind === "palm" ? 10 : 7);
    if (kind === "palm") this.burst("chip_wood", x, y, 5);
    if (NODES[kind].drink) return;
    const spr = this.nodeSprites.get(n.id)!;
    if (kind === "palm" || kind === "bush" || kind === "crate") this.retexture(n, spr, this.nodeTexture(n, true));
    else {
      spr.setVisible(false);
      this.shadows.get(n.id)?.setVisible(false);
      this.solid.delete(`${n.x},${n.y}`);
    }
  }

  /* ----------------------------------------------------------------- frame */

  update(_: number, deltaMs: number) {
    if (!this.ready) return;
    // Real elapsed time (Phaser smooths delta toward 60 fps, which slows the game on slow devices).
    const dt = Math.min(0.25, (this.game.loop.rawDelta || deltaMs) / 1000);
    const g = useGame.getState();
    const hud = useHud.getState();
    if (!hud.sleep) g.tick(dt);
    this.moving = false;
    const night = isNight(g.clock);
    const storm = g.weather === "storm";
    const wet = g.weather !== "clear";
    setMood(hud.sleep ? "sleep" : storm ? "storm" : night ? "night" : "day", g.weather);

    // Water and palms move faster in a storm.
    const prof = currentProfile();
    lastPos = { island: this.islandId, x: this.player.x, y: this.player.y };
    if (this.time.now - this.fpsAt > 500) {
      this.fpsAt = this.time.now;
      hud.setFps(Math.round(this.game.loop.actualFps));
    }
    if (prof.castShadows !== this.shadowsOn) {
      this.shadowsOn = prof.castShadows;
      for (const sh of this.shadows.values()) sh.setAlpha(prof.castShadows ? 0.24 : 0);
    }
    const wf = Math.floor(this.time.now / (storm ? prof.waterMs * 0.6 : prof.waterMs)) % WATER_FRAMES;
    if (wf !== this.waterFrame) {
      this.waterFrame = wf;
      this.water.setTexture(`water_${this.islandId}_${wf}`);
    }
    const sway = this.time.now / (storm ? 140 : 420);
    if (prof.sway) for (const p of this.palms) {
      if (p.img.texture.key === "palm_stump") continue;
      this.retexture(p.node, p.img, `palm_${p.v}_${Math.floor(sway + p.phase) % 3}`);
    }
    const gust = this.time.now / (storm ? 180 : 650);
    if (prof.sway) for (const d of this.decor) {
      const key = `${d.kind}_${d.v}_${Math.floor(gust + d.phase) % 2}`;
      if (d.img.texture.key !== key) d.img.setTexture(key);
    }

    // Light: dusk tint, then darkness with pools of light.
    const c = g.clock / DAY_SECONDS;
    let darkness = c < 0.06 ? 0.74 * (1 - c / 0.06) : c > 0.64 ? Math.min(0.74, ((c - 0.64) / 0.1) * 0.74) : 0;
    darkness = Math.min(0.8, darkness + (storm ? 0.3 : wet ? 0.14 : 0));
    const duskA = c > 0.55 && c < 0.74 ? Math.sin(((c - 0.55) / 0.19) * Math.PI) * 0.16 : c < 0.08 ? (1 - c / 0.08) * 0.1 : 0;
    this.dusk.setAlpha(duskA);
    // Colour of the light through the day: warm morning, white noon, golden evening.
    const keys: [number, number[]][] = [
      [0, [150, 160, 210]],
      [0.08, [255, 214, 176]],
      [0.2, [255, 244, 228]],
      [0.32, [255, 255, 255]],
      [0.5, [255, 252, 244]],
      [0.6, [255, 226, 190]],
      [0.68, [255, 190, 150]],
      [0.76, [190, 170, 214]],
      [1, [150, 160, 210]],
    ];
    let ki = 0;
    while (ki < keys.length - 2 && c > keys[ki + 1][0]) ki++;
    const [c0, a0] = keys[ki];
    const [c1, a1] = keys[ki + 1];
    const u = Math.min(1, Math.max(0, (c - c0) / (c1 - c0)));
    const tint = a0.map((v, j) => Math.round(v + (a1[j] - v) * u));
    const grey = storm ? 0.82 : wet ? 0.92 : 1;
    this.grade.setFillStyle(Phaser.Display.Color.GetColor(tint[0] * grey, tint[1] * grey, tint[2] * grey));
    // Cloud shadows drift with the wind by day.
    this.clouds.tilePositionX += dt * (storm ? 14 : 4);
    this.clouds.tilePositionY += dt * (storm ? 5 : 1.5);
    this.clouds.setAlpha(prof.clouds ? (storm ? 0.22 : wet ? 0.16 : 0.1) * (1 - Math.min(1, darkness / 0.4)) : 0);
    const lamp = darkness > 0.2;
    const hutKey = lamp ? "hut_lit" : "hut";
    if (this.hutSpr.texture.key !== hutKey) this.hutSpr.setTexture(hutKey);
    if (darkness > 0.01 || this.dark.visible) this.dark.clear();
    this.dark.setVisible(darkness > 0.01);
    if (darkness > 0.01) {
      this.dark.fill(hex(COL.night), darkness);
      const flick = 1 + Math.sin(this.time.now / 90) * 0.04;
      for (const f of this.fires) this.dark.erase("light_80", f.x - 80 * flick, f.y - 80 * flick);
      if (g.beaconLit && this.beacon) this.dark.erase("light_80", this.beacon.node.x * TILE + 8 - 80, this.beacon.node.y * TILE - 30 - 80);
      this.dark.erase("light_24", this.player.x - 24, this.player.y - 34);
      const isl = getIsland(this.islandId);
      this.dark.erase("light_48", isl.hut.x * TILE + 21 - 48, isl.hut.y * TILE - 5 - 48);
      const d = getIsland(this.islandId).dockEnd;
      this.dark.erase("light_24", d.x * TILE + 58 - 24, d.y * TILE + 2 - 24);
    }

    // Weather particles follow the camera.
    const view = this.cameras.main.worldView;
    this.rain.setPosition(view.x - 20, view.y - 10);
    this.rain.emitting = wet;
    if (wet) this.rain.frequency = (storm ? 8 : 22) / prof.particles;
    if (storm && Math.random() < 0.0016) {
      this.cameras.main.flash(140, 230, 240, 255);
      this.time.delayedCall(250 + Math.random() * 900, () => sfx("thunder"));
    }
    this.flies.setPosition(this.player.x, this.player.y);
    this.flies.emitting = darkness > 0.35 && !wet && prof.life;

    if (this.gemSpr) {
      const d = Math.hypot(this.gemSpr.x - this.player.x, this.gemSpr.y - this.player.y);
      this.gemSpr.setAlpha(Math.max(0, Math.min(1, (70 - d) / 40)));
      if (d < 110 && Math.random() < dt * 0.8) this.burst("splash", this.gemSpr.x + (Math.random() - 0.5) * 6, this.gemSpr.y - 8, 1);
    }
    this.updateGulls(dt, night || wet || !prof.life);
    this.updateFish(dt);
    this.attackCd = Math.max(0, this.attackCd - dt);

    const busy = g.screen !== "play" || g.panel !== null || g.sailing !== null || hud.sleep !== null || this.entering;
    this.updateCrabs(dt, night);

    // Work in progress (gathering, fishing, digging)
    if (this.work) {
      const k = this.keys;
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
          const wt = this.work.target;
          const k = wt.kind === "node" ? wt.node.kind : wt.kind;
          sfx(k === "palm" ? "chop" : k === "rock" || k === "ore" ? "rock" : k === "dig" ? "dig" : k === "crate" ? "creak" : k === "fish" ? "whoosh" : "rustle");
        }
        if (Math.random() < dt * 3 && this.work.target.kind === "node") {
          const n = this.work.target.node;
          this.burst(n.kind === "palm" ? "chip_wood" : n.kind === "rock" || n.kind === "ore" ? "chip_stone" : "chip_leaf", n.x * TILE + 8, n.y * TILE + 8, 2);
        }
        if (this.work.t >= this.work.dur) {
          const t = this.work.target;
          this.work = null;
          hud.setProgress(null);
          this.finishWork(t);
        }
      }
      this.syncPlayer();
      return;
    }

    // Regrowth
    for (const n of this.nodes) {
      if (n.kind === "beacon") continue;
      const gone = this.isGone(n);
      const spr = this.nodeSprites.get(n.id);
      if (!spr) continue;
      const want = this.nodeTexture(n, gone);
      if (!gone && (!spr.visible || (spr.texture.key !== want && n.kind !== "palm" && n.kind !== "spring"))) {
        if (spr instanceof Phaser.GameObjects.Image) this.retexture(n, spr, want);
        spr.setVisible(true);
        this.shadows.get(n.id)?.setVisible(true);
        if (n.kind !== "driftwood" && n.kind !== "spring") this.solid.add(`${n.x},${n.y}`);
      } else if (!gone && n.kind === "palm" && spr.texture.key === "palm_stump") this.retexture(n, spr, want);
    }

    if (busy) {
      this.player.anims.stop();
      hud.setPrompt(null);
      this.seenActs = hud.acts;
      this.seenFires = hud.fires;
      this.syncPlayer();
      return;
    }

    // Movement
    const k = this.keys;
    let vx = (k.D.isDown || k.RIGHT.isDown ? 1 : 0) - (k.A.isDown || k.LEFT.isDown ? 1 : 0) + hud.stick.x;
    let vy = (k.S.isDown || k.DOWN.isDown ? 1 : 0) - (k.W.isDown || k.UP.isDown ? 1 : 0) + hud.stick.y;
    vx = Math.max(-1, Math.min(1, vx));
    vy = Math.max(-1, Math.min(1, vy));
    const mag = Math.hypot(vx, vy);
    if (mag > 1) {
      vx /= mag;
      vy /= mag;
    }
    const slow = (g.stats.energy < 15 ? 0.6 : 1) * (storm ? 0.85 : 1);
    // Move in small steps so a slow frame cannot carry the player through a rock.
    const foot = (x: number, y: number) => !this.blocked(x - 4, y - 2) && !this.blocked(x + 4, y - 2);
    const dist = SPEED * slow * dt;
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
      this.stepT += dt * (Math.hypot(vx, vy) || 1);
      if (this.stepT > 0.3) {
        this.stepT = 0;
        const under = this.tileAt(this.player.x, this.player.y - 2).t;
        sfx(under === T.Sand ? "step_sand" : under === T.Dock ? "step_wood" : under === T.Trail || under === T.Cave ? "step_stone" : "step_grass");
      }
      if (Math.abs(vx) > Math.abs(vy)) {
        this.facing = "side";
        this.flip = vx < 0;
      } else this.facing = vy > 0 ? "down" : "up";
      this.player.play(`walk_${this.facing}`, true);
      // Footprints in the sand (not on Low)
      if (prof.life && this.tileAt(this.player.x, this.player.y - 2).t === T.Sand && Math.hypot(this.player.x - this.lastStep.x, this.player.y - this.lastStep.y) > 7) {
        this.lastStep = { x: this.player.x, y: this.player.y };
        const step = this.add.image(this.player.x + (Math.random() < 0.5 ? -2 : 2), this.player.y - 1, "step").setDepth(1.5);
        this.tweens.add({ targets: step, alpha: 0, delay: 2500, duration: 1500, onComplete: () => step.destroy() });
      }
    } else {
      this.player.anims.stop();
      this.player.setTexture(`player_${this.facing}_0`);
    }
    this.syncPlayer();

    const t = this.target();
    hud.setPrompt(this.promptFor(t));
    const island = getIsland(this.islandId);
    const dockEnd = island.dockEnd;
    hud.setAtDock(Math.abs(this.player.x - (dockEnd.x * TILE + 8)) < 14 && Math.abs(this.player.y - 4 - dockEnd.y * TILE) < 24);
    hud.setNearFire(g.campfires.some((f) => f.island === this.islandId && Math.hypot(f.x * TILE + 8 - this.player.x, f.y * TILE + 10 - this.player.y) < 30));
    if (t && t.kind !== "dock" && t.kind !== "trader") {
      const at =
        t.kind === "node"
          ? { x: t.node.x * TILE + 8, y: t.node.y * TILE + 8 }
          : t.kind === "crab"
            ? { x: t.crab.spr.x, y: t.crab.spr.y - 4 }
            : t.kind === "fish"
              ? { x: t.fish.spr.x, y: t.fish.spr.y }
              : t.kind === "dig"
                ? { x: island.dig.x * TILE + 8, y: island.dig.y * TILE + 8 }
                : t.kind === "gem" && this.gemSpr
                  ? { x: this.gemSpr.x, y: this.gemSpr.y - 6 }
                  : t.kind === "summit" && island.summit
                    ? { x: island.summit.x * TILE + 8, y: island.summit.y * TILE }
                : this.facingPoint();
      this.marker.setPosition(at.x, at.y).setVisible(true);
    } else this.marker.setVisible(false);

    const tapAct = hud.acts !== this.seenActs;
    const tapFire = hud.fires !== this.seenFires;
    this.seenActs = hud.acts;
    this.seenFires = hud.fires;
    if (t && (Phaser.Input.Keyboard.JustDown(k.E) || Phaser.Input.Keyboard.JustDown(k.SPACE) || tapAct)) this.act(t);
    if (Phaser.Input.Keyboard.JustDown(k.F) || tapFire) {
      const tx = Math.floor((this.player.x + (this.facing === "side" ? (this.flip ? -16 : 16) : 0)) / TILE);
      const ty = Math.floor((this.player.y - 4 + (this.facing === "down" ? 16 : this.facing === "up" ? -16 : 0)) / TILE);
      const tile = island.tiles[ty]?.[tx];
      if (!count(g.inventory, "campfire_kit")) g.say("Craft a campfire kit first (5 wood, 3 stone).", "bad");
      else if (tile !== T.Sand && tile !== T.Grass) g.say("Build the fire on open sand or grass.", "bad");
      else if (this.solid.has(`${tx},${ty}`)) g.say("Something is in the way.", "bad");
      else if (g.placeCampfire(tx, ty)) sfx("fire");
    }
  }

  private syncPlayer() {
    this.player.setFlipX(this.facing === "side" && this.flip);
    this.player.setDepth(100 + this.player.y);
    this.playerShadow.setPosition(this.player.x + 1, this.player.y - 1);
    this.syncTool();
  }

  /** Shows the right tool in hand: swinging or thrusting while working, carried otherwise. */
  private syncTool() {
    const inv = useGame.getState().inventory;
    let tool: ToolKey | null = null;
    let mode: "carry" | "walk" | "swing" | "thrust" = "carry";
    let phase = 0;
    if (this.work) {
      const t = this.work.target;
      const k = t.kind === "node" ? t.node.kind : t.kind;
      tool = toolFor(k, inv);
      if (tool) this.held = tool;
      mode = tool === "fishing_spear" ? "thrust" : "swing";
      phase = tool === "fishing_spear" ? Math.min(1, this.work.t / this.work.dur) : (this.work.t % 0.42) / 0.42;
    } else if (this.strikeAnim && this.time.now - this.strikeAnim.start < this.strikeAnim.dur) {
      tool = this.strikeAnim.tool;
      mode = tool === "fishing_spear" ? "thrust" : "swing";
      phase = (this.time.now - this.strikeAnim.start) / this.strikeAnim.dur;
    } else {
      // Put away a tool that is no longer in the pack (a new game, for example).
      if (this.held && !count(inv, this.held)) this.held = null;
      tool = this.held;
      mode = this.moving ? "walk" : "carry";
      phase = this.walkPhase;
    }
    if (!tool) {
      this.tool.setVisible(false);
      return;
    }
    if (this.tool.texture.key !== `tool_${tool}`) this.tool.setTexture(`tool_${tool}`);
    this.tool.setVisible(true);
    poseTool(this.tool, this.player, this.facing, this.flip, mode, phase);
  }
}

/** The crossing: the boat rides the swell out of one harbour and into the next. */
export class SailScene extends Phaser.Scene {
  constructor() {
    super("sail");
  }
  create() {
    registerArt(this);
    setMood("sail");
    sfx("horn");
    const g = useGame.getState();
    const from = g.sailing?.from ?? g.island;
    const to = g.sailing?.to ?? 0;
    for (let f = 0; f < 4; f++) if (!this.textures.exists(`sea_${f}`)) this.textures.addCanvas(`sea_${f}`, paintSeaTile(f));
    for (const id of [from, to]) if (!this.textures.exists(`thumb_${id}`)) this.textures.addCanvas(`thumb_${id}`, islandThumb(id));
    const cam = this.cameras.main;
    const zoom = viewZoom(this.scale.width, this.scale.height);
    cam.setZoom(zoom);
    const W = Math.ceil(cam.width / zoom);
    const H = Math.ceil(cam.height / zoom);
    cam.centerOn(W / 2, H / 2);
    const sea = this.add.tileSprite(0, 0, W + 2, H + 2, "sea_0").setOrigin(0);
    const leave = this.add.image(W * 0.1, H * 0.5, `thumb_${from}`).setOrigin(1, 0.5);
    const arrive = this.add.image(W + 200, H * 0.5, `thumb_${to}`).setOrigin(0, 0.5);
    const boatKey = BOAT_KEYS[Math.max(1, g.boat)];
    const boat = this.add.image(W / 2, H / 2 + 10, boatKey).setOrigin(0.5, 1).setDepth(10);
    const wake = this.add.particles(0, 0, "splash", { speedX: { min: -70, max: -40 }, speedY: { min: -6, max: 6 }, lifespan: 900, frequency: 60, alpha: { start: 0.9, end: 0 } }).setDepth(9);
    const gull = this.add.sprite(W * 0.2, H * 0.22, "gull_0").play("gull_fly").setDepth(20);
    const gullShadow = this.add.image(0, 0, "shadow_8").setAlpha(0.2).setDepth(5);
    const dest = ISLANDS[to];
    const label = this.add
      .text(W / 2, H * 0.12, `Sailing to ${dest.name}`, { fontFamily: FONT, fontSize: "8px", color: COL.flowerW, resolution: 4, stroke: COL.ink, strokeThickness: 2 })
      .setOrigin(0.5)
      .setDepth(30);
    const storm = g.weather === "storm";
    const start = this.time.now;
    const DUR = 4200;
    const onUpdate = () => {
      const t = (this.time.now - start) / 1000;
      const u = Math.min(1, (this.time.now - start) / DUR);
      sea.setTexture(`sea_${Math.floor(t * 6) % 4}`);
      sea.tilePositionX = t * 46;
      leave.x = W * 0.1 - t * 46;
      arrive.x = W + 20 - Math.max(0, u - 0.45) * (W * 0.75);
      boat.y = H / 2 + 10 + Math.sin(t * 3) * 1.5;
      boat.rotation = Math.sin(t * 2.2) * (storm ? 0.08 : 0.035);
      wake.setPosition(boat.x - boat.width / 2 + 4, boat.y - 3);
      gull.x = W * 0.2 + t * 20;
      gull.y = H * 0.22 + Math.sin(t * 4) * 2;
      gullShadow.setPosition(gull.x + 6, gull.y + 40);
      label.setAlpha(Math.min(1, t * 1.5));
    };
    this.events.on("update", onUpdate);
    this.events.once("shutdown", () => this.events.off("update", onUpdate));
    const painted = loadIsland(to);
    this.time.delayedCall(DUR, () => {
      painted.then(() => {
        useGame.getState().arrive();
        this.scene.start("island");
      });
    });
  }
}

/** Phaser game config used by the React wrapper. The first scene listed is the one that starts. */
export function makeConfig(parent: HTMLElement, opts: { fps: number; first: "island" | "sail" | "interior"; renderScale: number }): Phaser.Types.Core.GameConfig {
  const all = { island: IslandScene, sail: SailScene, interior: InteriorScene };
  const order = [opts.first, ...(["island", "sail", "interior"] as const).filter((k) => k !== opts.first)];
  return {
    type: Phaser.AUTO,
    parent,
    backgroundColor: COL.abyss,
    pixelArt: true,
    roundPixels: true,
    fps: { target: opts.fps, limit: opts.fps, smoothStep: false },
    // Fixed-size canvas at the render scale, displayed at the window size (GameView resizes it).
    scale: { mode: Phaser.Scale.NONE, width: Math.round(parent.clientWidth * opts.renderScale), height: Math.round(parent.clientHeight * opts.renderScale), zoom: 1 / opts.renderScale },
    scene: order.map((k) => all[k]),
    audio: { noAudio: true },
  };
}
