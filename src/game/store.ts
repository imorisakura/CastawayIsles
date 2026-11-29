"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { DAY_SECONDS, DECAY, ISLANDS, ITEMS, NODES, RECIPES, type ItemId, type NodeKind, type Recipe } from "./data";
import { rng } from "./art";
import { TASKS, dayKey, weekKey, type Counter, type Counts, type Progress } from "./tasks";

export type Screen = "loading" | "title" | "play" | "rescued" | "dead";
export type Panel = null | "pack" | "craft" | "chart" | "shop" | "tasks";

export interface Stats {
  health: number;
  hunger: number;
  thirst: number;
  energy: number;
}

export interface LogLine {
  id: number;
  text: string;
  tone: "good" | "bad" | "info";
}

/** Task progress. Kept across new games, so it belongs to the player, not to one castaway. */
export interface Tally {
  life: Counts;
  day: { key: string; c: Counts };
  week: { key: string; c: Counts };
  /** Recipe ids ever crafted. */
  made: string[];
  /** Island ids ever reached. */
  reached: number[];
  /** Longest single run, in days. */
  bestDay: number;
  rescues: number;
}

const freshTally = (): Tally => ({ life: {}, day: { key: dayKey(), c: {} }, week: { key: weekKey(), c: {} }, made: [], reached: [0], bestDay: 1, rescues: 0 });

/** Task progress with stale daily and weekly periods reset to zero. */
export function progressOf(t: Tally, now = new Date()): Progress {
  return {
    day: t.day.key === dayKey(now) ? t.day.c : {},
    week: t.week.key === weekKey(now) ? t.week.c : {},
    life: t.life,
    made: t.made,
    reached: t.reached,
    bestDay: t.bestDay,
    rescues: t.rescues,
  };
}

interface GameState {
  screen: Screen;
  panel: Panel;
  island: number;
  inventory: Partial<Record<ItemId, number>>;
  stats: Stats;
  boat: number;
  /** Seconds into the current day (0 = dawn). */
  clock: number;
  day: number;
  /** nodeId -> epoch ms when it grows back (Infinity = gone). */
  depleted: Record<string, number>;
  campfires: { island: number; x: number; y: number }[];
  beaconLit: boolean;
  sailing: null | { from: number; to: number; start: number };
  log: LogLine[];
  startedAt: number;
  tally: Tally;
  /** Claimed task rewards: `${wallet}|${taskId}|${period}` -> transaction signature. */
  claims: Record<string, string>;

  setScreen: (s: Screen) => void;
  setPanel: (p: Panel) => void;
  newGame: () => void;
  tick: (dt: number) => void;
  harvest: (nodeId: string, kind: NodeKind) => string;
  consume: (item: ItemId) => boolean;
  canCraft: (r: Recipe) => { ok: boolean; reason?: string };
  craft: (id: string) => string;
  placeCampfire: (x: number, y: number) => boolean;
  rest: () => string;
  sail: (to: number) => string;
  arrive: () => void;
  grant: (item: ItemId, qty: number, note: string) => void;
  say: (text: string, tone?: LogLine["tone"]) => void;
  /** Counts toward tasks, and logs any task this completes. */
  track: (events: Partial<Record<Counter, number>>, extra?: { made?: string; reached?: number; rescued?: boolean }) => void;
  setClaims: (c: Record<string, string>) => void;
}

const FULL: Stats = { health: 100, hunger: 100, thirst: 100, energy: 100 };
let logId = 1;
const clamp = (n: number) => Math.max(0, Math.min(100, n));
export const isNight = (clock: number) => clock > DAY_SECONDS * 0.72 || clock < DAY_SECONDS * 0.06;

const fresh = () => ({
  island: 0,
  inventory: {} as Partial<Record<ItemId, number>>,
  stats: { ...FULL },
  boat: 0,
  clock: DAY_SECONDS * 0.12,
  day: 1,
  depleted: {} as Record<string, number>,
  campfires: [] as GameState["campfires"],
  beaconLit: false,
  sailing: null,
  log: [] as LogLine[],
  startedAt: Date.now(),
});

export const count = (inv: Partial<Record<ItemId, number>>, id: ItemId) => inv[id] ?? 0;

export const useGame = create<GameState>()(
  persist(
    (set, get) => ({
      screen: "loading",
      panel: null,
      ...fresh(),
      tally: freshTally(),
      claims: {},

      setScreen: (screen) => set({ screen }),
      setPanel: (panel) => set({ panel: get().panel === panel ? null : panel }),

      newGame: () => {
        set({ ...fresh(), screen: "play", panel: null });
        get().say("You wash up on Wreck Cay. Find water, food and wood.", "info");
      },

      say: (text, tone = "info") => set((s) => ({ log: [{ id: logId++, text, tone }, ...s.log].slice(0, 6) })),

      tick: (dt) => {
        const s = get();
        if (s.screen !== "play" || s.sailing) return;
        const night = isNight(s.clock);
        const st = { ...s.stats };
        st.hunger = clamp(st.hunger - DECAY.hunger * dt);
        st.thirst = clamp(st.thirst - DECAY.thirst * dt);
        st.energy = clamp(st.energy - DECAY.energy * dt * (night ? 1.6 : 1));
        const starving = (st.hunger === 0 ? 1 : 0) + (st.thirst === 0 ? 1.5 : 0) + (st.energy === 0 ? 0.5 : 0);
        if (starving) st.health = clamp(st.health - starving * 0.9 * dt);
        else if (st.hunger > 60 && st.thirst > 60) st.health = clamp(st.health + 0.25 * dt);
        let clock = s.clock + dt;
        let day = s.day;
        if (clock >= DAY_SECONDS) {
          clock -= DAY_SECONDS;
          day += 1;
        }
        set({ stats: st, clock, day });
        if (day !== s.day) get().track({ days: 1 });
        if (st.health <= 0) set({ screen: "dead", panel: null });
      },

      harvest: (nodeId, kind) => {
        const def = NODES[kind];
        const s = get();
        if (def.drink) {
          set({ stats: { ...s.stats, thirst: clamp(s.stats.thirst + def.drink) } });
          get().say(`You drink from the spring. Thirst +${def.drink}.`, "good");
          get().track({ meals: 1 });
          return "drank";
        }
        const r = rng(Date.now() & 0xffffff);
        const inv = { ...s.inventory };
        const got: string[] = [];
        let total = 0;
        let wood = 0;
        for (const [item, [lo, hi]] of Object.entries(def.yields) as [ItemId, [number, number]][]) {
          const n = lo + Math.floor(r() * (hi - lo + 1));
          if (n > 0) {
            inv[item] = (inv[item] ?? 0) + n;
            total += n;
            if (item === "wood") wood += n;
            got.push(`${n} ${ITEMS[item].name.toLowerCase()}`);
          }
        }
        const until = def.respawn ? Date.now() + def.respawn * 1000 : Number.POSITIVE_INFINITY;
        set({
          inventory: inv,
          depleted: { ...s.depleted, [nodeId]: until },
          stats: { ...s.stats, energy: clamp(s.stats.energy - 1.5) },
        });
        const text = got.length ? `+ ${got.join(", ")}` : "Nothing useful here.";
        get().say(text, got.length ? "good" : "info");
        if (total) get().track({ gathered: total, wood });
        return text;
      },

      consume: (item) => {
        const s = get();
        const food = ITEMS[item].food;
        if (!food || !count(s.inventory, item)) return false;
        const st = { ...s.stats };
        if (food.hunger) st.hunger = clamp(st.hunger + food.hunger);
        if (food.thirst) st.thirst = clamp(st.thirst + food.thirst);
        if (food.health) st.health = clamp(st.health + food.health);
        set({ stats: st, inventory: { ...s.inventory, [item]: count(s.inventory, item) - 1 } });
        get().say(`You use ${ITEMS[item].name.toLowerCase()}.`, "good");
        get().track({ meals: 1 });
        return true;
      },

      canCraft: (r) => {
        const s = get();
        if (r.island !== undefined && r.island !== s.island) return { ok: false, reason: `Only on ${ISLANDS[r.island].name}` };
        if (r.makes === "beacon" && s.beaconLit) return { ok: false, reason: "Already lit" };
        if (r.needsBoat !== undefined && s.boat !== r.needsBoat) {
          return { ok: false, reason: s.boat > r.needsBoat ? "Already built" : `Needs a ${["", "raft", "sailboat"][r.needsBoat]} first` };
        }
        if (["raft", "sailboat", "outrigger"].includes(r.makes) && r.needsBoat === undefined && s.boat >= 1) return { ok: false, reason: "Already built" };
        for (const [item, n] of Object.entries(r.needs) as [ItemId, number][]) {
          if (count(s.inventory, item) < n) return { ok: false, reason: `Need ${n} ${ITEMS[item].name.toLowerCase()}` };
        }
        return { ok: true };
      },

      craft: (id) => {
        const r = RECIPES.find((x) => x.id === id)!;
        const check = get().canCraft(r);
        if (!check.ok) return check.reason!;
        const s = get();
        const inv = { ...s.inventory };
        for (const [item, n] of Object.entries(r.needs) as [ItemId, number][]) inv[item] = count(inv, item) - n;
        if (r.makes === "raft" || r.makes === "sailboat" || r.makes === "outrigger") {
          const tier = { raft: 1, sailboat: 2, outrigger: 3 }[r.makes];
          set({ inventory: inv, boat: tier });
          get().say(`Your ${r.label.toLowerCase()} is moored at the dock.`, "good");
          get().track({ crafted: 1 }, { made: r.id });
          return "ok";
        }
        if (r.makes === "beacon") {
          set({ inventory: inv, beaconLit: true });
          get().say("The beacon blazes. A ship turns toward the island.", "good");
          get().track({ crafted: 1 }, { made: r.id, rescued: true });
          setTimeout(() => set({ screen: "rescued", panel: null }), 2600);
          return "ok";
        }
        inv[r.makes] = count(inv, r.makes) + 1;
        set({ inventory: inv });
        get().say(`Crafted: ${r.label}.`, "good");
        get().track({ crafted: 1 }, { made: r.id });
        return "ok";
      },

      placeCampfire: (x, y) => {
        const s = get();
        if (!count(s.inventory, "campfire_kit")) return false;
        set({
          inventory: { ...s.inventory, campfire_kit: count(s.inventory, "campfire_kit") - 1 },
          campfires: [...s.campfires, { island: s.island, x, y }],
        });
        get().say("Campfire built. Rest beside it to sleep through the night.", "good");
        get().track({ fires: 1 });
        return true;
      },

      rest: () => {
        const s = get();
        const toDawn = s.clock > DAY_SECONDS * 0.06 ? DAY_SECONDS - s.clock + DAY_SECONDS * 0.08 : DAY_SECONDS * 0.08 - s.clock;
        const hours = toDawn / DAY_SECONDS;
        set({
          clock: DAY_SECONDS * 0.08,
          day: s.clock > DAY_SECONDS * 0.06 ? s.day + 1 : s.day,
          stats: {
            ...s.stats,
            energy: 100,
            hunger: clamp(s.stats.hunger - 22 * hours),
            thirst: clamp(s.stats.thirst - 28 * hours),
            health: clamp(s.stats.health + 15),
          },
        });
        get().say("You sleep by the fire and wake at dawn.", "good");
        get().track(s.clock > DAY_SECONDS * 0.06 ? { nights: 1, days: 1 } : { nights: 1 });
        return "ok";
      },

      sail: (to) => {
        const s = get();
        const dest = ISLANDS[to];
        if (to === s.island) return "You are already here.";
        if (s.boat < dest.needsBoat) return `Needs a ${["", "raft", "sailboat", "iron outrigger"][dest.needsBoat]}.`;
        set({ sailing: { from: s.island, to, start: Date.now() }, panel: null });
        return "ok";
      },

      arrive: () => {
        const s = get();
        if (!s.sailing) return;
        const dest = ISLANDS[s.sailing.to];
        const compass = count(s.inventory, "compass") > 0;
        const cost = (Math.abs(dest.crossing - ISLANDS[s.sailing.from].crossing) + 6) * (compass ? 0.5 : 1);
        set({
          island: dest.id,
          sailing: null,
          stats: { ...s.stats, hunger: clamp(s.stats.hunger - cost), thirst: clamp(s.stats.thirst - cost * 1.2), energy: clamp(s.stats.energy - cost * 0.6) },
        });
        get().say(`Landed on ${dest.name}. ${dest.blurb}${compass ? " The compass kept the crossing short." : ""}`, "info");
        get().track({ voyages: 1 }, { reached: dest.id });
      },

      track: (events, extra = {}) => {
        const s = get();
        const now = new Date();
        const before = progressOf(s.tally, now);
        const add = (c: Counts) => {
          const out = { ...c };
          for (const [k, v] of Object.entries(events) as [Counter, number][]) if (v) out[k] = (out[k] ?? 0) + v;
          return out;
        };
        const t = s.tally;
        const tally: Tally = {
          life: add(t.life),
          day: { key: dayKey(now), c: add(before.day) },
          week: { key: weekKey(now), c: add(before.week) },
          made: extra.made && !t.made.includes(extra.made) ? [...t.made, extra.made] : t.made,
          reached: extra.reached !== undefined && !t.reached.includes(extra.reached) ? [...t.reached, extra.reached] : t.reached,
          bestDay: Math.max(t.bestDay, s.day),
          rescues: t.rescues + (extra.rescued ? 1 : 0),
        };
        set({ tally });
        const after = progressOf(tally, now);
        for (const task of TASKS) {
          if (task.progress(before) < task.goal && task.progress(after) >= task.goal) {
            get().say(`Task done: ${task.label}. Claim ${task.reward} devnet RLO in Tasks (T).`, "good");
          }
        }
      },

      setClaims: (c) => set((s) => ({ claims: { ...s.claims, ...c } })),

      grant: (item, qty, note) => {
        const s = get();
        set({ inventory: { ...s.inventory, [item]: count(s.inventory, item) + qty } });
        get().say(note, "good");
      },
    }),
    {
      name: "castaway-isles-save",
      version: 2,
      // Saves from before tasks existed get an empty tally.
      migrate: (old) => ({ ...(old as object), tally: freshTally(), claims: {} }) as unknown as GameState,
      // Screen, open panel and an in-progress crossing are session state; the loading screen always runs first.
      partialize: ({ screen, panel, sailing, ...rest }) => {
        void screen;
        void panel;
        void sailing;
        return rest;
      },
      // depleted uses Infinity, which JSON cannot hold
      storage: {
        getItem: (k) => {
          const raw = localStorage.getItem(k);
          return raw ? JSON.parse(raw, (_, v) => (v === "__inf" ? Number.POSITIVE_INFINITY : v)) : null;
        },
        setItem: (k, v) => localStorage.setItem(k, JSON.stringify(v, (_, x) => (x === Number.POSITIVE_INFINITY ? "__inf" : x))),
        removeItem: (k) => localStorage.removeItem(k),
      },
    },
  ),
);

export const hasSave = () => {
  try {
    const raw = localStorage.getItem("castaway-isles-save");
    if (!raw) return false;
    const st = JSON.parse(raw).state;
    return (st?.stats?.health ?? 0) > 0 && !st?.beaconLit && (st?.log?.length ?? 0) > 0;
  } catch {
    return false;
  }
};
