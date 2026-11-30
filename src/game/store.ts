"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { DAY_SECONDS, DECAY, GEM_REWARD, ISLANDS, ITEMS, NODES, RECIPES, SKILLS, WEATHER, levelOf, type ItemId, type NodeKind, type Recipe, type Skill, type Weather } from "./data";
import { useHud } from "./hud";
import { sfx } from "./audio";
import { getIsland, walkable } from "./world";
import { rng } from "./gfx/core";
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
  gems: number[];
}

const freshTally = (): Tally => ({ life: {}, day: { key: dayKey(), c: {} }, week: { key: weekKey(), c: {} }, made: [], reached: [0], bestDay: 1, rescues: 0, gems: [] });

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
    gems: t.gems ?? [],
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
  weather: Weather;
  /** Crates the last storm washed ashore. */
  washed: { id: string; island: number; x: number; y: number }[];
  /** Islands whose treasure has been dug up this run. */
  dug: number[];
  skills: Record<Skill, number>;
  /** Interior the player is in (not saved: a reload starts outside). */
  inside: null | { kind: "cave" | "hut"; island: number };
  /** Chests opened this run, by room key. */
  looted: string[];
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
  /** The hut: sleep until dawn in the evening or at night, a two-hour nap by day. */
  sleepHut: () => string;
  sail: (to: number) => string;
  arrive: () => void;
  grant: (item: ItemId, qty: number, note: string) => void;
  say: (text: string, tone?: LogLine["tone"]) => void;
  /** Counts toward tasks, and logs any task this completes. */
  track: (events: Partial<Record<Counter, number>>, extra?: { made?: string; reached?: number; rescued?: boolean }) => void;
  setClaims: (c: Record<string, string>) => void;
  hurt: (amount: number, why: string) => void;
  /** Dawn: count the day, roll the weather, and let a finished storm wash crates ashore. */
  newDay: () => void;
  xp: (skill: Skill, n: number) => void;
  /** Multiplier from a skill level, e.g. 0.93 for foraging level 2. */
  perk: (skill: Skill) => number;
  catchFish: (ok: boolean) => void;
  crabDefeated: () => void;
  digTreasure: () => void;
  /** Picks up the island's hidden gem (once per browser). */
  findGem: () => void;
  /** Reaching a summit cairn: counts once per island per run. */
  reachSummit: () => void;
  setInside: (v: GameState["inside"]) => void;
  /** Opens a room's chest once per run. */
  lootChest: (key: string, loot: Partial<Record<ItemId, number>>) => boolean;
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
  weather: "clear" as Weather,
  washed: [] as GameState["washed"],
  dug: [] as number[],
  skills: { forage: 0, survival: 0, sea: 0 } as Record<Skill, number>,
  inside: null as GameState["inside"],
  looted: [] as string[],
});

function rollWeather(day: number): Weather {
  if (day < 2) return "clear";
  const r = Math.random();
  if (r < WEATHER.storm.chance) return "storm";
  if (r < WEATHER.storm.chance + WEATHER.rain.chance) return "rain";
  return "clear";
}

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
        const w = WEATHER[s.weather];
        const keep = get().perk("survival");
        const st = { ...s.stats };
        st.hunger = clamp(st.hunger - DECAY.hunger * dt * keep);
        st.thirst = clamp(st.thirst - DECAY.thirst * dt * keep * w.thirst);
        st.energy = clamp(st.energy - DECAY.energy * dt * (night ? 1.6 : 1) * w.energy);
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
        if (day !== s.day) get().newDay();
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
        if (total) {
          get().track({ gathered: total, wood });
          get().xp("forage", 2);
        }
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
        const sick = !!ITEMS[item].risk && Math.random() < ITEMS[item].risk!;
        if (sick) {
          st.health = clamp(st.health - 8);
          st.thirst = clamp(st.thirst - 10);
        }
        set({ stats: st, inventory: { ...s.inventory, [item]: count(s.inventory, item) - 1 } });
        sfx(food.thirst && !food.hunger ? "drink" : "eat");
        if (sick) get().say(`The raw ${ITEMS[item].name.toLowerCase().replace("raw ", "")} turns your stomach. Health -8. Cook it next time.`, "bad");
        else get().say(`You use ${ITEMS[item].name.toLowerCase()}.`, "good");
        get().track({ meals: 1 });
        return true;
      },

      canCraft: (r) => {
        const s = get();
        if (r.island !== undefined && r.island !== s.island) return { ok: false, reason: `Only on ${ISLANDS[r.island].name}` };
        if (r.makes === "beacon" && s.beaconLit) return { ok: false, reason: "Already lit" };
        if (r.needsFire && !useHud.getState().nearFire) return { ok: false, reason: "Stand beside a campfire" };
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
        sfx("craft");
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
        const toDawn = s.clock > DAY_SECONDS * 0.06 ? DAY_SECONDS - s.clock + DAY_SECONDS * 0.1 : DAY_SECONDS * 0.1 - s.clock;
        const hours = toDawn / DAY_SECONDS;
        set({
          clock: DAY_SECONDS * 0.1,
          day: s.clock > DAY_SECONDS * 0.06 ? s.day + 1 : s.day,
          stats: {
            ...s.stats,
            energy: 100,
            hunger: clamp(s.stats.hunger - 22 * hours),
            thirst: clamp(s.stats.thirst - 28 * hours),
            health: clamp(s.stats.health + 15),
          },
        });
        get().say("You sleep by the fire and wake in the morning light.", "good");
        get().track({ nights: 1 });
        if (s.clock > DAY_SECONDS * 0.06) get().newDay();
        return "ok";
      },

      sleepHut: () => {
        const s = get();
        const late = s.clock > DAY_SECONDS * 0.6 || s.clock < DAY_SECONDS * 0.06;
        if (late) {
          const nextDay = s.clock > DAY_SECONDS * 0.06;
          const toDawn = nextDay ? DAY_SECONDS - s.clock + DAY_SECONDS * 0.08 : DAY_SECONDS * 0.08 - s.clock;
          const hours = toDawn / DAY_SECONDS;
          set({
            clock: DAY_SECONDS * 0.1,
            day: nextDay ? s.day + 1 : s.day,
            stats: { ...s.stats, energy: 100, hunger: clamp(s.stats.hunger - 18 * hours), thirst: clamp(s.stats.thirst - 22 * hours), health: clamp(s.stats.health + 30) },
          });
          get().say("You sleep safe and dry in the hut and wake to full daylight. Health +30.", "good");
          get().track({ nights: 1 });
          if (nextDay) get().newDay();
          return "ok";
        }
        const nap = DAY_SECONDS / 12;
        set({
          clock: s.clock + nap,
          stats: { ...s.stats, energy: clamp(s.stats.energy + 45), health: clamp(s.stats.health + 8), hunger: clamp(s.stats.hunger - 5), thirst: clamp(s.stats.thirst - 6) },
        });
        get().say("You nap in the shade of the hut for two hours. Energy +45.", "good");
        return "ok";
      },

      sail: (to) => {
        const s = get();
        const dest = ISLANDS[to];
        if (to === s.island) return "You are already here.";
        if (s.boat < dest.needsBoat) return `Needs a ${["", "raft", "sailboat", "iron outrigger"][dest.needsBoat]}.`;
        if (s.weather === "storm") return "The storm makes the sea too rough to sail. Wait for the weather to turn.";
        set({ sailing: { from: s.island, to, start: Date.now() }, panel: null });
        return "ok";
      },

      arrive: () => {
        const s = get();
        if (!s.sailing) return;
        const dest = ISLANDS[s.sailing.to];
        const compass = count(s.inventory, "compass") > 0;
        const cost = (Math.abs(dest.crossing - ISLANDS[s.sailing.from].crossing) + 6) * (compass ? 0.5 : 1) * get().perk("sea");
        set({
          island: dest.id,
          sailing: null,
          stats: { ...s.stats, hunger: clamp(s.stats.hunger - cost), thirst: clamp(s.stats.thirst - cost * 1.2), energy: clamp(s.stats.energy - cost * 0.6) },
        });
        get().say(`Landed on ${dest.name}. ${dest.blurb}${compass ? " The compass kept the crossing short." : ""}`, "info");
        get().track({ voyages: 1 }, { reached: dest.id });
        get().xp("sea", 12);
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
          gems: t.gems ?? [],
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

      hurt: (amount, why) => {
        const s = get();
        if (s.screen !== "play") return;
        const health = clamp(s.stats.health - amount);
        set({ stats: { ...s.stats, health } });
        get().say(why, "bad");
        if (health <= 0) set({ screen: "dead", panel: null });
      },

      perk: (skill) => 1 - SKILLS[skill].per * (levelOf(get().skills[skill]) - 1),

      xp: (skill, n) => {
        const s = get();
        const before = levelOf(s.skills[skill]);
        const skills = { ...s.skills, [skill]: s.skills[skill] + n };
        set({ skills });
        const after = levelOf(skills[skill]);
        if (after > before) {
          get().say(`${SKILLS[skill].label} reached level ${after}: ${SKILLS[skill].perk}.`, "good");
          sfx("levelup");
        }
      },

      newDay: () => {
        const s = get();
        const weather = rollWeather(s.day);
        let washed = s.washed;
        if (s.weather === "storm") {
          const isl = getIsland(s.island);
          const spots = isl.beach.filter((b) => walkable(isl.tiles[b.y][b.x]));
          const made: GameState["washed"] = [];
          for (let i = 0; i < 2 && spots.length; i++) {
            const b = spots.splice(Math.floor(Math.random() * spots.length), 1)[0];
            made.push({ id: `w-${s.island}-${s.day}-${i}`, island: s.island, x: b.x, y: b.y });
          }
          washed = [...s.washed, ...made].slice(-8);
          if (made.length) get().say("The storm has passed. Crates washed up on the beach.", "good");
        }
        set({ weather, washed });
        if (weather !== "clear") get().say(WEATHER[weather].note, weather === "storm" ? "bad" : "info");
        get().track({ days: 1 });
        get().xp("survival", 6);
      },

      catchFish: (ok) => {
        const s = get();
        if (!ok) {
          get().say("The fish darts away.", "info");
          return;
        }
        set({ inventory: { ...s.inventory, raw_fish: count(s.inventory, "raw_fish") + 1 }, stats: { ...s.stats, energy: clamp(s.stats.energy - 1.5) } });
        get().say("+ 1 raw fish. Cook it at a campfire.", "good");
        get().track({ fish: 1, gathered: 1 });
        get().xp("forage", 3);
      },

      crabDefeated: () => {
        const s = get();
        set({ inventory: { ...s.inventory, crab_meat: count(s.inventory, "crab_meat") + 1 } });
        get().say("+ 1 crab meat.", "good");
        get().track({ crabs: 1 });
        get().xp("survival", 3);
      },

      setInside: (inside) => set({ inside }),

      lootChest: (key, loot) => {
        const s = get();
        if (s.looted.includes(key)) return false;
        const inv = { ...s.inventory };
        for (const [item, n] of Object.entries(loot) as [ItemId, number][]) inv[item] = count(inv, item) + n;
        set({ inventory: inv, looted: [...s.looted, key] });
        get().say(`The old chest holds ${Object.entries(loot).map(([k, n]) => `${n} ${ITEMS[k as ItemId].name.toLowerCase()}`).join(", ")}.`, "good");
        get().track({ treasure: 1 });
        return true;
      },

      reachSummit: () => {
        const s = get();
        const view = ISLANDS.filter((d) => d.id !== s.island).map((d) => d.name).join(", ");
        get().say(`You stand on the summit of ${ISLANDS[s.island].name}. Far out you can see ${view}.`, "good");
        get().track({ summits: 1 });
        get().xp("survival", 10);
      },

      findGem: () => {
        const s = get();
        const gems = s.tally.gems ?? [];
        if (gems.includes(s.island)) return;
        set({ tally: { ...s.tally, gems: [...gems, s.island] } });
        get().say(`You found the hidden gem of ${ISLANDS[s.island].name}! Claim ${GEM_REWARD} devnet RLO.`, "good");
        useHud.getState().setGemFound(s.island);
      },

      digTreasure: () => {
        const s = get();
        if (s.dug.includes(s.island)) return;
        const loot = ISLANDS[s.island].treasure;
        const inv = { ...s.inventory };
        for (const [item, n] of Object.entries(loot) as [ItemId, number][]) inv[item] = count(inv, item) + n;
        set({ inventory: inv, dug: [...s.dug, s.island] });
        get().say(`You dig up a sea chest: ${Object.entries(loot).map(([k, n]) => `${n} ${ITEMS[k as ItemId].name.toLowerCase()}`).join(", ")}.`, "good");
        get().track({ treasure: 1 });
        get().xp("forage", 8);
      },

      grant: (item, qty, note) => {
        const s = get();
        set({ inventory: { ...s.inventory, [item]: count(s.inventory, item) + qty } });
        get().say(note, "good");
      },
    }),
    {
      name: "castaway-isles-save",
      version: 4,
      // Older saves get the fields they did not have yet.
      migrate: (old, v) => {
        const o = old as Partial<GameState>;
        return {
          ...o,
          tally: v < 2 ? freshTally() : { ...o.tally!, gems: o.tally?.gems ?? [] },
          claims: v < 2 ? {} : o.claims,
          weather: o.weather ?? "clear",
          washed: o.washed ?? [],
          dug: o.dug ?? [],
          looted: o.looted ?? [],
          skills: o.skills ?? { forage: 0, survival: 0, sea: 0 },
          // Version 4 made the islands bigger: old positions no longer fit.
          ...(v < 4 ? { depleted: {}, campfires: [], washed: [] } : {}),
        } as unknown as GameState;
      },
      // Screen, open panel and an in-progress crossing are session state; the loading screen always runs first.
      partialize: ({ screen, panel, sailing, inside, ...rest }) => {
        void screen;
        void panel;
        void sailing;
        void inside;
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
