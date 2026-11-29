import * as Phaser from "phaser";
import { PALETTE, artKeys, getArt } from "./art";
import { DAY_SECONDS, ISLANDS, ITEMS, NODES, type NodeKind } from "./data";
import { useHud } from "./hud";
import { count, isNight, useGame } from "./store";
import { MAP_H, MAP_W, T, TILE, getIsland, walkable, type WorldNode } from "./world";

const ZOOM = 3;
const SPEED = 62;
const BOAT_KEYS = ["", "raft", "sailboat", "outrigger"];

/** Registers every texture (painted during loading by prepareArt) and the animations, once per game. */
export function registerArt(scene: Phaser.Scene) {
  if (scene.textures.exists("player_down_0")) return;
  for (const k of artKeys()) scene.textures.addCanvas(k, getArt(k)!);
  const anim = (key: string, frames: string[], rate: number) =>
    scene.anims.create({ key, frames: frames.map((f) => ({ key: f })), frameRate: rate, repeat: -1 });
  anim("walk_down", ["player_down_0", "player_down_1"], 6);
  anim("walk_up", ["player_up_0", "player_up_1"], 6);
  anim("walk_side", ["player_side_0", "player_side_1"], 6);
  anim("fire", ["campfire_0", "campfire_1"], 5);
}

export class IslandScene extends Phaser.Scene {
  private player!: Phaser.GameObjects.Sprite;
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private seenActs = useHud.getState().acts;
  private seenFires = useHud.getState().fires;
  private facing: "down" | "up" | "side" = "down";
  private flip = false;
  private nodeSprites = new Map<string, Phaser.GameObjects.Image>();
  private solid = new Set<string>();
  private night!: Phaser.GameObjects.Rectangle;
  private water!: Phaser.GameObjects.TileSprite;
  private marker!: Phaser.GameObjects.Image;
  private harvest: null | { node: WorldNode; t: number; dur: number } = null;
  private boat?: Phaser.GameObjects.Image;
  private fires: Phaser.GameObjects.Sprite[] = [];
  private beacon?: Phaser.GameObjects.Image;
  private islandId = -1;
  private unsub?: () => void;

  constructor() {
    super("island");
  }

  create() {
    registerArt(this);
    const g = useGame.getState();
    this.islandId = g.island;
    const island = getIsland(g.island);
    const w = MAP_W * TILE;
    const h = MAP_H * TILE;

    // Sea: an animated deep-water layer under everything.
    this.water = this.add.tileSprite(-200, -200, w + 400, h + 400, "t_deep_0").setOrigin(0).setDepth(0);

    // Ground: painted once into one canvas texture.
    const key = `ground_${g.island}`;
    if (!this.textures.exists(key)) {
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      const ctx = c.getContext("2d")!;
      const tex = (name: string) => (this.textures.get(name).getSourceImage() as HTMLCanvasElement);
      for (let y = 0; y < MAP_H; y++) {
        for (let x = 0; x < MAP_W; x++) {
          const t = island.tiles[y][x];
          const v = (x * 7 + y * 13) % 3;
          if (t === T.Deep) continue;
          let name = { [T.Shallow]: "shallow", [T.Sand]: "sand", [T.Grass]: "grass", [T.Jungle]: "jungle", [T.Dock]: "dock" }[t]!;
          if (t === T.Shallow && [island.tiles[y - 1]?.[x], island.tiles[y + 1]?.[x], island.tiles[y]?.[x - 1], island.tiles[y]?.[x + 1]].includes(T.Sand)) name = "foam";
          if (t === T.Dock) ctx.drawImage(tex(`t_shallow_${v}`), x * TILE, y * TILE);
          ctx.drawImage(tex(`t_${name}_${v}`), x * TILE, y * TILE);
        }
      }
      this.textures.addCanvas(key, c);
    }
    this.add.image(0, 0, key).setOrigin(0).setDepth(1);

    // Nodes
    for (const n of island.nodes) {
      const tex = n.kind === "beacon" ? (g.beaconLit ? "beacon_lit" : "beacon_unlit") : n.kind;
      const img = this.add.image(n.x * TILE + 8, n.y * TILE + 16, tex).setOrigin(0.5, 1).setDepth(10 + n.y);
      this.nodeSprites.set(n.id, img);
      if (n.kind === "beacon") this.beacon = img;
      if (n.kind !== "driftwood" && n.kind !== "spring") this.solid.add(`${n.x},${n.y}`);
    }

    // Dock: the player's boat and the trader moored alongside.
    const d = island.dockEnd;
    this.add.image(d.x * TILE + 34, d.y * TILE + 10, "trader").setDepth(9).setOrigin(0.5, 1);
    this.refreshBoat();

    for (const f of g.campfires.filter((c) => c.island === g.island)) this.addFire(f.x, f.y);

    // Player
    this.player = this.add.sprite(island.spawn.x * TILE + 8, island.spawn.y * TILE + 14, "player_down_0").setOrigin(0.5, 1);
    this.marker = this.add.image(0, 0, "coin").setScale(0.5).setDepth(900).setVisible(false);

    this.night = this.add.rectangle(-4000, -4000, 12000, 12000, Phaser.Display.Color.HexStringToColor(PALETTE.N).color, 1).setOrigin(0).setScrollFactor(0).setDepth(1000).setAlpha(0);

    this.cameras.main.setZoom(ZOOM).setBounds(-40, -40, w + 80, h + 80).startFollow(this.player, true, 0.12, 0.12).setRoundPixels(true);

    const kb = this.input.keyboard!;
    this.keys = kb.addKeys("W,A,S,D,UP,DOWN,LEFT,RIGHT,E,SPACE,F") as Record<string, Phaser.Input.Keyboard.Key>;
    kb.addCapture("UP,DOWN,LEFT,RIGHT,SPACE");

    // Test hook, only with ?debug in the URL: read state and move the player to a tile.
    if (typeof window !== "undefined" && new URLSearchParams(window.location.search).has("debug")) {
      (window as unknown as { __castaway: unknown }).__castaway = {
        game: useGame,
        hud: useHud,
        island: () => getIsland(this.islandId),
        teleport: (tx: number, ty: number) => {
          this.player.setPosition(tx * TILE + 8, ty * TILE + 14);
        },
        face: (dir: "down" | "up" | "side", left = false) => {
          this.facing = dir;
          this.flip = left;
        },
      };
    }

    this.unsub = useGame.subscribe((s, prev) => {
      if (s.boat !== prev.boat) this.refreshBoat();
      if (s.beaconLit !== prev.beaconLit && this.beacon) this.beacon.setTexture(s.beaconLit ? "beacon_lit" : "beacon_unlit");
      if (s.campfires.length > prev.campfires.length) {
        const f = s.campfires[s.campfires.length - 1];
        if (f.island === this.islandId) this.addFire(f.x, f.y);
      }
      if (s.sailing && !prev.sailing) this.scene.start("sail");
      if (s.island !== this.islandId && !s.sailing) this.scene.restart();
    });
    this.events.once("shutdown", () => {
      this.unsub?.();
      useHud.getState().setPrompt(null);
      useHud.getState().setProgress(null);
    });
  }

  private refreshBoat() {
    const g = useGame.getState();
    const d = getIsland(this.islandId).dockEnd;
    this.boat?.destroy();
    this.boat = undefined;
    if (g.boat > 0) this.boat = this.add.image(d.x * TILE - 18, d.y * TILE + 12, BOAT_KEYS[g.boat]).setDepth(9).setOrigin(0.5, 1);
  }

  private addFire(x: number, y: number) {
    const s = this.add.sprite(x * TILE + 8, y * TILE + 16, "campfire_0").setOrigin(0.5, 1).setDepth(10 + y);
    s.play("fire");
    this.fires.push(s);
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

  /** What the player can act on right now. */
  private target(): { kind: "node"; node: WorldNode } | { kind: "dock" } | { kind: "trader" } | { kind: "fire" } | null {
    const g = useGame.getState();
    const island = getIsland(this.islandId);
    const px = this.player.x;
    const py = this.player.y - 4;
    const fx = px + (this.facing === "side" ? (this.flip ? -10 : 10) : 0);
    const fy = py + (this.facing === "down" ? 10 : this.facing === "up" ? -10 : 0);
    let best: WorldNode | null = null;
    let bestD = 18;
    for (const n of island.nodes) {
      if ((g.depleted[n.id] ?? 0) > Date.now()) continue;
      const d = Math.hypot(n.x * TILE + 8 - fx, n.y * TILE + 10 - fy);
      if (d < bestD) {
        bestD = d;
        best = n;
      }
    }
    if (best) return { kind: "node", node: best };
    for (const f of g.campfires.filter((c) => c.island === this.islandId)) {
      if (Math.hypot(f.x * TILE + 8 - fx, f.y * TILE + 10 - fy) < 18) return { kind: "fire" };
    }
    const d = island.dockEnd;
    const onDockEnd = Math.abs(px - (d.x * TILE + 8)) < 12 && Math.abs(py - d.y * TILE) < 22;
    if (onDockEnd) return this.flip && this.facing === "side" ? { kind: "dock" } : this.facing === "side" ? { kind: "trader" } : { kind: "dock" };
    return null;
  }

  private promptFor(t: ReturnType<IslandScene["target"]>): string | null {
    const g = useGame.getState();
    if (!t) return null;
    if (t.kind === "dock") return g.boat ? "E: Board your boat and open the sea chart" : "E: Open the sea chart (build a raft to sail)";
    if (t.kind === "trader") return "E: Trade with Marlo (RLO shop)";
    if (t.kind === "fire") return isNight(g.clock) ? "E: Rest by the fire until dawn" : "E: Rest by the fire (sleeps until dawn)";
    const n = t.node;
    if (n.kind === "beacon") return g.beaconLit ? "The beacon is lit" : "E: Light the beacon (10 wood, 2 sailcloth)";
    const def = NODES[n.kind as NodeKind];
    if (def.drink) return `E: Drink from the ${def.label.toLowerCase()}`;
    if (def.tool && !count(g.inventory, def.tool) && !(def.bestTool && count(g.inventory, def.bestTool))) {
      return `${def.label}: needs a ${ITEMS[def.tool].name.toLowerCase()}`;
    }
    return `E: ${n.kind === "palm" ? "Chop" : n.kind === "rock" || n.kind === "ore" ? "Break" : n.kind === "crate" ? "Open" : "Gather"} ${def.label.toLowerCase()}`;
  }

  private act(t: NonNullable<ReturnType<IslandScene["target"]>>) {
    const g = useGame.getState();
    if (t.kind === "dock") return g.setPanel("chart");
    if (t.kind === "trader") return g.setPanel("shop");
    if (t.kind === "fire") return g.rest();
    const n = t.node;
    if (n.kind === "beacon") {
      if (!g.beaconLit) g.setPanel("craft");
      return;
    }
    const def = NODES[n.kind as NodeKind];
    let dur = def.handTime;
    if (def.bestTool && count(g.inventory, def.bestTool)) dur = def.bestTime;
    else if (def.tool) dur = count(g.inventory, def.tool) ? def.toolTime : undefined;
    if (dur === undefined) return g.say(`You need a ${ITEMS[def.tool!].name.toLowerCase()} for that.`, "bad");
    if (g.stats.energy < 3) return g.say("Too tired. Eat, then rest by a campfire.", "bad");
    this.harvest = { node: n, t: 0, dur };
  }

  update(_: number, deltaMs: number) {
    const dt = Math.min(0.05, deltaMs / 1000);
    const g = useGame.getState();
    g.tick(dt);

    this.water.tilePositionX += dt * 6;
    this.water.tilePositionY += Math.sin(this.time.now / 1400) * dt * 3;

    // Day and night
    const c = g.clock / DAY_SECONDS;
    const dark = c < 0.06 ? 0.5 * (1 - c / 0.06) : c > 0.62 ? Math.min(0.55, ((c - 0.62) / 0.12) * 0.55) : 0;
    this.night.setAlpha(dark);

    const hud = useHud.getState();
    const busy = g.screen !== "play" || g.panel !== null || g.sailing !== null;

    // Harvesting in progress
    if (this.harvest) {
      const k = this.keys;
      const moving = k.W.isDown || k.A.isDown || k.S.isDown || k.D.isDown || k.UP.isDown || k.DOWN.isDown || k.LEFT.isDown || k.RIGHT.isDown || hud.stick.x !== 0 || hud.stick.y !== 0;
      if (moving || busy) {
        this.harvest = null;
        hud.setProgress(null);
      } else {
        this.harvest.t += dt;
        hud.setProgress(Math.min(1, this.harvest.t / this.harvest.dur));
        if (this.harvest.t >= this.harvest.dur) {
          const n = this.harvest.node;
          this.harvest = null;
          hud.setProgress(null);
          if (n.kind !== "beacon") {
            const kind = n.kind as NodeKind;
            g.harvest(n.id, kind);
            if (!NODES[kind].drink) {
              const img = this.nodeSprites.get(n.id)!;
              if (kind === "palm") img.setTexture("palm_stump");
              else img.setVisible(false);
              if (kind !== "palm") this.solid.delete(`${n.x},${n.y}`);
            }
          }
        }
      }
      this.player.anims.stop();
      return;
    }

    // Regrowth
    for (const n of getIsland(this.islandId).nodes) {
      if (n.kind === "beacon") continue;
      const until = g.depleted[n.id];
      const img = this.nodeSprites.get(n.id)!;
      const gone = until !== undefined && until > Date.now();
      if (!gone && (img.texture.key === "palm_stump" || !img.visible)) {
        img.setTexture(n.kind).setVisible(true);
        if (n.kind !== "driftwood" && n.kind !== "spring") this.solid.add(`${n.x},${n.y}`);
      } else if (gone && img.visible && n.kind !== "palm" && img.texture.key === n.kind) {
        img.setVisible(false);
      } else if (gone && n.kind === "palm" && img.texture.key === "palm") {
        img.setTexture("palm_stump");
      }
    }

    if (busy) {
      this.player.anims.stop();
      hud.setPrompt(null);
      this.seenActs = hud.acts;
      this.seenFires = hud.fires;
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
    const slow = g.stats.energy < 15 ? 0.6 : 1;
    const nx = this.player.x + vx * SPEED * slow * dt;
    const ny = this.player.y + vy * SPEED * slow * dt;
    const foot = (x: number, y: number) => !this.blocked(x - 4, y - 2) && !this.blocked(x + 4, y - 2);
    if (vx && foot(nx, this.player.y)) this.player.x = nx;
    if (vy && foot(this.player.x, ny)) this.player.y = ny;

    if (vx || vy) {
      if (Math.abs(vx) > Math.abs(vy)) {
        this.facing = "side";
        this.flip = vx < 0;
      } else this.facing = vy > 0 ? "down" : "up";
      this.player.setFlipX(this.facing === "side" && this.flip);
      this.player.play(`walk_${this.facing}`, true);
    } else {
      this.player.anims.stop();
      this.player.setTexture(`player_${this.facing}_0`);
    }
    this.player.setDepth(10 + Math.floor((this.player.y - 1) / TILE) + 0.5);

    const t = this.target();
    hud.setPrompt(this.promptFor(t));
    const dockEnd = getIsland(this.islandId).dockEnd;
    hud.setAtDock(Math.abs(this.player.x - (dockEnd.x * TILE + 8)) < 14 && Math.abs(this.player.y - 4 - dockEnd.y * TILE) < 24);
    if (t?.kind === "node") {
      this.marker.setPosition(t.node.x * TILE + 8, t.node.y * TILE - 10 + Math.sin(this.time.now / 200) * 1.5).setVisible(true);
    } else this.marker.setVisible(false);

    const tapAct = hud.acts !== this.seenActs;
    const tapFire = hud.fires !== this.seenFires;
    this.seenActs = hud.acts;
    this.seenFires = hud.fires;
    if (t && (Phaser.Input.Keyboard.JustDown(k.E) || Phaser.Input.Keyboard.JustDown(k.SPACE) || tapAct)) this.act(t);
    if (Phaser.Input.Keyboard.JustDown(k.F) || tapFire) {
      const tx = Math.floor((this.player.x + (this.facing === "side" ? (this.flip ? -16 : 16) : 0)) / TILE);
      const ty = Math.floor((this.player.y - 4 + (this.facing === "down" ? 16 : this.facing === "up" ? -16 : 0)) / TILE);
      const tile = getIsland(this.islandId).tiles[ty]?.[tx];
      if (!count(g.inventory, "campfire_kit")) g.say("Craft a campfire kit first (5 wood, 3 stone).", "bad");
      else if (tile !== T.Sand && tile !== T.Grass) g.say("Build the fire on open sand or grass.", "bad");
      else if (this.solid.has(`${tx},${ty}`)) g.say("Something is in the way.", "bad");
      else g.placeCampfire(tx, ty);
    }
  }
}

/** The crossing: the boat rides the swell for a few seconds, then lands on the next island. */
export class SailScene extends Phaser.Scene {
  constructor() {
    super("sail");
  }
  create() {
    registerArt(this);
    const g = useGame.getState();
    const cam = this.cameras.main;
    const W = cam.width / ZOOM;
    const H = cam.height / ZOOM;
    cam.setZoom(ZOOM).centerOn(W / 2, H / 2);
    const sea = this.add.tileSprite(0, 0, W * 2, H * 2, "t_deep_1").setOrigin(0);
    const swell = this.add.tileSprite(0, H * 0.55, W * 2, 16, "t_shallow_2").setOrigin(0).setAlpha(0.5);
    const boat = this.add.image(W / 2, H / 2 + 6, BOAT_KEYS[Math.max(1, g.boat)]).setOrigin(0.5, 1);
    const gull = this.add.image(W * 0.2, H * 0.25, "gull");
    const dest = ISLANDS[g.sailing?.to ?? 0];
    const label = this.add
      .text(W / 2, H * 0.16, `Sailing to ${dest.name}`, { fontFamily: "Pixelify Sans, monospace", fontSize: "8px", color: PALETTE.C, resolution: 4 })
      .setOrigin(0.5);
    const start = this.time.now;
    this.events.on("update", () => {
      const t = (this.time.now - start) / 1000;
      sea.tilePositionX = t * 40;
      swell.tilePositionX = t * 70;
      boat.y = H / 2 + 6 + Math.sin(t * 3) * 1.5;
      boat.rotation = Math.sin(t * 2.2) * 0.04;
      gull.x = W * 0.2 + t * 18;
      gull.y = H * 0.25 + Math.sin(t * 4) * 2;
      label.setAlpha(Math.min(1, t));
    });
    this.time.delayedCall(4200, () => {
      useGame.getState().arrive();
      this.scene.start("island");
    });
  }
}

/** Phaser game config used by the React wrapper. */
export function makeConfig(parent: HTMLElement): Phaser.Types.Core.GameConfig {
  return {
    type: Phaser.AUTO,
    parent,
    backgroundColor: PALETTE.D,
    pixelArt: true,
    roundPixels: true,
    scale: { mode: Phaser.Scale.RESIZE, width: parent.clientWidth, height: parent.clientHeight },
    scene: [IslandScene, SailScene],
    audio: { noAudio: true },
  };
}
