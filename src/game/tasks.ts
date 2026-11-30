/**
 * Daily, weekly and one-time tasks plus survivor rewards. Shared by the game (progress) and the
 * server (reward table and periods). The server pays from its own copy of this table, never from
 * numbers the browser sends. Periods are UTC: daily resets at 00:00 UTC, weekly on Monday 00:00 UTC.
 */

export type TaskKind = "daily" | "weekly" | "once" | "survivor" | "gem";
export type Counter = "wood" | "gathered" | "crafted" | "meals" | "nights" | "voyages" | "days" | "fires" | "purchases" | "fish" | "crabs" | "treasure" | "summits";
export type Counts = Partial<Record<Counter, number>>;

/** What the game hands to a task to measure progress. Stale periods arrive already zeroed. */
export interface Progress {
  day: Counts;
  week: Counts;
  life: Counts;
  made: string[];
  reached: number[];
  bestDay: number;
  rescues: number;
  /** Islands whose hidden gem has been found. */
  gems: number[];
}

export interface TaskDef {
  id: string;
  kind: TaskKind;
  label: string;
  desc: string;
  icon: string;
  /** Devnet RLO paid from the pool. */
  reward: number;
  goal: number;
  progress: (p: Progress) => number;
}

const n = (c: Counts, k: Counter) => c[k] ?? 0;

export const TASKS: TaskDef[] = [
  // Daily
  { id: "d_wood", kind: "daily", label: "Woodcutter", desc: "Gather 25 wood.", icon: "item_wood", reward: 10, goal: 25, progress: (p) => n(p.day, "wood") },
  { id: "d_meals", kind: "daily", label: "Well fed", desc: "Eat or drink 6 times.", icon: "item_coconut", reward: 8, goal: 6, progress: (p) => n(p.day, "meals") },
  { id: "d_craft", kind: "daily", label: "Handiwork", desc: "Craft 3 items.", icon: "item_stone_axe", reward: 10, goal: 3, progress: (p) => n(p.day, "crafted") },
  { id: "d_fish", kind: "daily", label: "Catch of the day", desc: "Spear 3 fish.", icon: "item_raw_fish", reward: 10, goal: 3, progress: (p) => n(p.day, "fish") },
  { id: "d_night", kind: "daily", label: "Safe night", desc: "Sleep by a campfire or in a hut.", icon: "campfire_0", reward: 12, goal: 1, progress: (p) => n(p.day, "nights") },

  // Weekly
  { id: "w_gather", kind: "weekly", label: "Stockpile", desc: "Gather 300 materials of any kind.", icon: "item_stone", reward: 50, goal: 300, progress: (p) => n(p.week, "gathered") },
  { id: "w_voyage", kind: "weekly", label: "Island hopper", desc: "Make 6 sea crossings.", icon: "raft", reward: 40, goal: 6, progress: (p) => n(p.week, "voyages") },
  { id: "w_days", kind: "weekly", label: "Long haul", desc: "Live through 7 in-game days.", icon: "palm", reward: 60, goal: 7, progress: (p) => n(p.week, "days") },
  { id: "w_crabs", kind: "weekly", label: "Crab wrangler", desc: "Fend off 10 crabs.", icon: "crab_0", reward: 35, goal: 10, progress: (p) => n(p.week, "crabs") },
  { id: "w_fires", kind: "weekly", label: "Fire keeper", desc: "Build 5 campfires.", icon: "campfire_1", reward: 30, goal: 5, progress: (p) => n(p.week, "fires") },

  // Once per wallet
  { id: "o_axe", kind: "once", label: "First tool", desc: "Craft a stone axe.", icon: "item_stone_axe", reward: 10, goal: 1, progress: (p) => (p.made.includes("stone_axe") ? 1 : 0) },
  { id: "o_fire", kind: "once", label: "First light", desc: "Build your first campfire.", icon: "item_campfire_kit", reward: 10, goal: 1, progress: (p) => Math.min(1, n(p.life, "fires")) },
  { id: "o_raft", kind: "once", label: "Shipwright", desc: "Build a raft.", icon: "raft", reward: 20, goal: 1, progress: (p) => (p.made.includes("raft") ? 1 : 0) },
  { id: "o_shop", kind: "once", label: "Marlo's customer", desc: "Buy anything from Marlo.", icon: "trader", reward: 10, goal: 1, progress: (p) => Math.min(1, n(p.life, "purchases")) },
  { id: "o_treasure", kind: "once", label: "Treasure hunter", desc: "Dig up a buried sea chest.", icon: "chest", reward: 25, goal: 1, progress: (p) => Math.min(1, n(p.life, "treasure")) },
  { id: "o_summit", kind: "once", label: "Summit climber", desc: "Climb the trail to a mountain summit.", icon: "cairn_0", reward: 20, goal: 1, progress: (p) => Math.min(1, n(p.life, "summits")) },
  { id: "o_palm", kind: "once", label: "Landfall", desc: "Reach Palm Atoll.", icon: "palm", reward: 20, goal: 1, progress: (p) => (p.reached.includes(1) ? 1 : 0) },
  { id: "o_iron", kind: "once", label: "Iron in the reef", desc: "Reach Iron Reef.", icon: "ore", reward: 35, goal: 1, progress: (p) => (p.reached.includes(2) ? 1 : 0) },
  { id: "o_beacon", kind: "once", label: "Last island", desc: "Reach Beacon Isle.", icon: "beacon_unlit", reward: 50, goal: 1, progress: (p) => (p.reached.includes(3) ? 1 : 0) },

  // Survivor rewards, once per wallet, for how long one castaway lasts
  { id: "s_day3", kind: "survivor", label: "Still standing", desc: "Survive to day 3 in one run.", icon: "player_down_0", reward: 20, goal: 3, progress: (p) => p.bestDay },
  { id: "s_day7", kind: "survivor", label: "One week ashore", desc: "Survive to day 7 in one run.", icon: "player_down_0", reward: 50, goal: 7, progress: (p) => p.bestDay },
  { id: "s_day15", kind: "survivor", label: "Hardened castaway", desc: "Survive to day 15 in one run.", icon: "player_down_0", reward: 100, goal: 15, progress: (p) => p.bestDay },
  { id: "s_day30", kind: "survivor", label: "Island legend", desc: "Survive to day 30 in one run.", icon: "player_down_0", reward: 200, goal: 30, progress: (p) => p.bestDay },
  // Hidden gems, one per island, once per wallet
  { id: "g_0", kind: "gem", label: "Gem of Wreck Cay", desc: "Find the gem hidden deep in the mountain cave on Wreck Cay.", icon: "gem_0", reward: 1000, goal: 1, progress: (p) => (p.gems.includes(0) ? 1 : 0) },
  { id: "g_1", kind: "gem", label: "Gem of Palm Atoll", desc: "Find the gem hidden deep in the mountain cave on Palm Atoll.", icon: "gem_0", reward: 1000, goal: 1, progress: (p) => (p.gems.includes(1) ? 1 : 0) },
  { id: "g_2", kind: "gem", label: "Gem of Iron Reef", desc: "Find the gem hidden deep in the rock cave on Iron Reef.", icon: "gem_0", reward: 1000, goal: 1, progress: (p) => (p.gems.includes(2) ? 1 : 0) },
  { id: "g_3", kind: "gem", label: "Gem of Beacon Isle", desc: "Find the gem hidden deep in the rock cave on Beacon Isle.", icon: "gem_0", reward: 1000, goal: 1, progress: (p) => (p.gems.includes(3) ? 1 : 0) },
  { id: "s_rescued", kind: "survivor", label: "Rescued", desc: "Light the beacon and get off the islands.", icon: "beacon_lit", reward: 150, goal: 1, progress: (p) => Math.min(1, p.rescues) },
];

export const TASK_BY_ID = Object.fromEntries(TASKS.map((t) => [t.id, t])) as Record<string, TaskDef>;

export const KIND_LABEL: Record<TaskKind, string> = { daily: "Daily", weekly: "Weekly", once: "Once", survivor: "Survivor", gem: "Hidden gems" };

/* Periods, all UTC */

export const dayKey = (d = new Date()) => d.toISOString().slice(0, 10);

export function weekKey(d = new Date()) {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const dow = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - dow);
  const y = t.getUTCFullYear();
  const wk = Math.ceil(((t.getTime() - Date.UTC(y, 0, 1)) / 86_400_000 + 1) / 7);
  return `${y}-W${String(wk).padStart(2, "0")}`;
}

export function periodOf(kind: TaskKind, d = new Date()) {
  if (kind === "daily") return dayKey(d);
  if (kind === "weekly") return weekKey(d);
  return "once";
}

/** Epoch ms of the next reset for a periodic kind. */
export function nextReset(kind: "daily" | "weekly", d = new Date()) {
  const midnight = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1);
  if (kind === "daily") return midnight;
  const dow = d.getUTCDay() || 7;
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 8 - dow);
}

/** On-chain memo that records a claim. The server reads these back to stop double claims. */
export const claimMemo = (taskId: string, period: string) => `castaway:task:${taskId}:${period}`;
export const CLAIM_MEMO_RE = /castaway:task:([a-z0-9_]+):([0-9A-Za-z-]+)/;
