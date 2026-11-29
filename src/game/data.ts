/** Game rules: items, nodes, recipes, islands and the RLO shop. Every number in the UI comes from here. */

export type ItemId =
  | "wood"
  | "stone"
  | "fiber"
  | "rope"
  | "cloth"
  | "coconut"
  | "berries"
  | "iron"
  | "stone_axe"
  | "pickaxe"
  | "steel_axe"
  | "water_flask"
  | "ration"
  | "sail"
  | "compass"
  | "campfire_kit";

export interface ItemDef {
  id: ItemId;
  name: string;
  desc: string;
  /** Eating or drinking it restores these stats. */
  food?: { hunger?: number; thirst?: number; health?: number };
}

export const ITEMS: Record<ItemId, ItemDef> = {
  wood: { id: "wood", name: "Wood", desc: "From palms and driftwood." },
  stone: { id: "stone", name: "Stone", desc: "Broken off beach rocks." },
  fiber: { id: "fiber", name: "Fiber", desc: "Stripped from bushes. Twist three into rope." },
  rope: { id: "rope", name: "Rope", desc: "Lashes rafts and tools together." },
  cloth: { id: "cloth", name: "Sailcloth", desc: "Salvaged from shipwreck crates." },
  coconut: { id: "coconut", name: "Coconut", desc: "Food and water in one shell.", food: { hunger: 18, thirst: 22 } },
  berries: { id: "berries", name: "Berries", desc: "A handful of sweet berries.", food: { hunger: 12, thirst: 4 } },
  iron: { id: "iron", name: "Iron ore", desc: "Mined on Iron Reef with a pickaxe." },
  stone_axe: { id: "stone_axe", name: "Stone axe", desc: "Fells palms. Needed for palm wood." },
  pickaxe: { id: "pickaxe", name: "Pickaxe", desc: "Breaks iron ore." },
  steel_axe: { id: "steel_axe", name: "Steel axe", desc: "Fells palms twice as fast." },
  water_flask: { id: "water_flask", name: "Water flask", desc: "Fresh water for the crossing.", food: { thirst: 60 } },
  ration: { id: "ration", name: "Ration pack", desc: "Biscuits and dried fish.", food: { hunger: 60, health: 10 } },
  sail: { id: "sail", name: "Sail", desc: "Needed for the sailboat." },
  compass: { id: "compass", name: "Compass", desc: "Halves what each sea crossing costs you." },
  campfire_kit: { id: "campfire_kit", name: "Campfire kit", desc: "Place it to rest through the night." },
};

export type NodeKind = "palm" | "driftwood" | "bush" | "rock" | "ore" | "crate" | "spring";

export interface NodeDef {
  kind: NodeKind;
  label: string;
  /** Seconds to harvest with bare hands (undefined = needs the tool). */
  handTime?: number;
  tool?: ItemId;
  toolTime?: number;
  /** Faster tool, if any. */
  bestTool?: ItemId;
  bestTime?: number;
  yields: Partial<Record<ItemId, [number, number]>>;
  /** Seconds before it grows back. Undefined = gone for good. */
  respawn?: number;
  /** Drinking from it instead of harvesting. */
  drink?: number;
}

export const NODES: Record<NodeKind, NodeDef> = {
  palm: { kind: "palm", label: "Palm tree", tool: "stone_axe", toolTime: 2.2, bestTool: "steel_axe", bestTime: 1.1, yields: { wood: [3, 4], coconut: [0, 2] }, respawn: 240 },
  driftwood: { kind: "driftwood", label: "Driftwood", handTime: 1.0, yields: { wood: [1, 2] }, respawn: 180 },
  bush: { kind: "bush", label: "Berry bush", handTime: 1.2, yields: { fiber: [2, 3], berries: [1, 2] }, respawn: 150 },
  rock: { kind: "rock", label: "Beach rock", handTime: 1.6, yields: { stone: [1, 3] }, respawn: 300 },
  ore: { kind: "ore", label: "Iron ore", tool: "pickaxe", toolTime: 2.4, yields: { iron: [1, 2], stone: [0, 1] }, respawn: 360 },
  crate: { kind: "crate", label: "Shipwreck crate", handTime: 1.4, yields: { cloth: [1, 2], rope: [0, 1], ration: [0, 1] } },
  spring: { kind: "spring", label: "Freshwater spring", handTime: 0.6, yields: {}, drink: 45 },
};

export interface Recipe {
  id: string;
  makes: ItemId | "raft" | "sailboat" | "outrigger" | "beacon";
  label: string;
  needs: Partial<Record<ItemId, number>>;
  /** Boat recipes need the previous boat. */
  needsBoat?: number;
  /** Only craftable on this island. */
  island?: number;
  desc: string;
}

export const RECIPES: Recipe[] = [
  { id: "rope", makes: "rope", label: "Rope", needs: { fiber: 3 }, desc: "Twist fiber into rope." },
  { id: "stone_axe", makes: "stone_axe", label: "Stone axe", needs: { wood: 2, stone: 2, fiber: 1 }, desc: "Fell palm trees for wood." },
  { id: "campfire_kit", makes: "campfire_kit", label: "Campfire kit", needs: { wood: 5, stone: 3 }, desc: "Rest through the night." },
  { id: "pickaxe", makes: "pickaxe", label: "Pickaxe", needs: { wood: 3, stone: 3, rope: 2 }, desc: "Mine iron ore on Iron Reef." },
  { id: "sail", makes: "sail", label: "Sail", needs: { cloth: 3, rope: 2 }, desc: "Cloth stitched to a rope frame." },
  { id: "raft", makes: "raft", label: "Raft", needs: { wood: 12, rope: 4 }, desc: "Reaches Palm Atoll." },
  { id: "sailboat", makes: "sailboat", label: "Sailboat", needs: { wood: 10, rope: 6, sail: 1 }, needsBoat: 1, desc: "Reaches Iron Reef." },
  { id: "outrigger", makes: "outrigger", label: "Iron outrigger", needs: { wood: 12, rope: 4, iron: 6 }, needsBoat: 2, desc: "Survives the open sea to Beacon Isle." },
  { id: "beacon", makes: "beacon", label: "Light the beacon", needs: { wood: 10, cloth: 2 }, island: 3, desc: "Signal a passing ship and get rescued." },
];

export const BOATS = ["None", "Raft", "Sailboat", "Iron outrigger"] as const;

export interface IslandDef {
  id: number;
  name: string;
  blurb: string;
  seed: number;
  /** Boat tier needed to sail here. */
  needsBoat: number;
  /** Hunger and thirst the crossing costs. */
  crossing: number;
  /** Position on the sea chart, 0-100. */
  chart: { x: number; y: number };
  nodes: Partial<Record<NodeKind, number>>;
  /** Ground mix. */
  jungle: number;
}

export const ISLANDS: IslandDef[] = [
  { id: 0, name: "Wreck Cay", blurb: "Where the ship went down. Driftwood, rocks and crates on the sand.", seed: 11, needsBoat: 0, crossing: 0, chart: { x: 16, y: 70 }, nodes: { palm: 14, driftwood: 9, bush: 8, rock: 8, crate: 5, spring: 1 }, jungle: 0.15 },
  { id: 1, name: "Palm Atoll", blurb: "A ring of palms and berry bushes. Plenty of fiber for rope.", seed: 29, needsBoat: 1, crossing: 12, chart: { x: 40, y: 38 }, nodes: { palm: 22, driftwood: 5, bush: 14, rock: 5, crate: 2, spring: 1 }, jungle: 0.35 },
  { id: 2, name: "Iron Reef", blurb: "Dark rock and iron ore. Bring a pickaxe.", seed: 47, needsBoat: 2, crossing: 18, chart: { x: 66, y: 66 }, nodes: { palm: 8, driftwood: 4, bush: 5, rock: 10, ore: 10, crate: 2, spring: 1 }, jungle: 0.05 },
  { id: 3, name: "Beacon Isle", blurb: "An old lighthouse on the shipping lane. Light it to be rescued.", seed: 83, needsBoat: 3, crossing: 26, chart: { x: 86, y: 22 }, nodes: { palm: 10, driftwood: 6, bush: 6, rock: 5, crate: 1, spring: 1 }, jungle: 0.25 },
];

/** Difficulty the economy and survival numbers are tuned for. */
export const DIFFICULTY = "Normal";

/**
 * The trader sells for RLO, a devnet test token with no value. Prices are in whole RLO.
 * Normal difficulty: supplies save time and lives, but the main path (axe, raft, sailboat,
 * pickaxe, outrigger) still has to be played. Stock is per wallet and checked by the server.
 */
export interface ShopItem {
  id: string;
  item: ItemId;
  qty: number;
  price: number;
  label: string;
  desc: string;
  /** Per-wallet stock: `day` resets at 00:00 UTC, `ever` is for the life of the wallet. */
  limit: { per: "day" | "ever"; n: number };
}

export const SHOP: ShopItem[] = [
  { id: "ration", item: "ration", qty: 1, price: 6, label: "Ration pack", desc: "Hunger +60 and health +10.", limit: { per: "day", n: 3 } },
  { id: "flask", item: "water_flask", qty: 1, price: 4, label: "Water flask", desc: "Thirst +60.", limit: { per: "day", n: 3 } },
  { id: "rope", item: "rope", qty: 2, price: 6, label: "Rope x2", desc: "Saves twisting 6 fiber.", limit: { per: "day", n: 3 } },
  { id: "campfire", item: "campfire_kit", qty: 1, price: 8, label: "Campfire kit", desc: "Build a fire and sleep through the night.", limit: { per: "day", n: 2 } },
  { id: "cloth", item: "cloth", qty: 3, price: 18, label: "Sailcloth x3", desc: "Enough cloth for one sail.", limit: { per: "day", n: 1 } },
  { id: "compass", item: "compass", qty: 1, price: 25, label: "Compass", desc: "Halves the food, water and energy each crossing costs.", limit: { per: "ever", n: 1 } },
  { id: "steel_axe", item: "steel_axe", qty: 1, price: 45, label: "Steel axe", desc: "Fells palms twice as fast.", limit: { per: "ever", n: 1 } },
  { id: "iron", item: "iron", qty: 2, price: 24, label: "Iron ore x2", desc: "The outrigger needs 6. Mining is cheaper.", limit: { per: "day", n: 2 } },
];

/** One starter claim per wallet, ever: devnet SOL and RLO from the game pool. */
export const FAUCET_SOL = 0.1;
export const FAUCET_RLO = 10;
export const RLO_DECIMALS = 6;

/** Survival clock: one in-game day is 4 real minutes. */
export const DAY_SECONDS = 240;
// Normal difficulty: full food lasts about 5.5 minutes, water about 4.5, energy about 7 (one day is 4).
export const DECAY = { hunger: 100 / 330, thirst: 100 / 270, energy: 100 / 420 }; // per real second
