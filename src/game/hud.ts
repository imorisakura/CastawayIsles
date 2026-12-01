"use client";

import { create } from "zustand";

/** Transient UI state shared between the Phaser scene and the React HUD (not saved). */
interface Hud {
  prompt: string | null;
  /** 0..1 while harvesting, null otherwise. */
  progress: number | null;
  /** True while the player stands at the end of the dock, where the boat is moored. */
  atDock: boolean;
  /** True while the player stands beside a campfire (cooking needs it). */
  nearFire: boolean;
  setNearFire: (v: boolean) => void;
  /** Screen flash when hurt, as a timestamp. */
  hurtAt: number;
  setHurt: () => void;
  /** Island whose gem was just found (shows the claim card), or null. */
  gemFound: number | null;
  setGemFound: (id: number | null) => void;
  /** Sleep in progress: where, and when it started (drives the eyelid overlay). */
  sleep: { where: "hut" | "fire"; at: number } | null;
  /** Which doorway to put the player at when coming back out of a room. */
  returnTo: { place: "hut" | "cave"; island: number } | null;
  /** Position to restore after the canvas restarts for a graphics change. */
  resume: { island: number; x: number; y: number } | null;
  setResume: (p: { island: number; x: number; y: number } | null) => void;
  fps: number;
  setFps: (n: number) => void;
  setReturnTo: (p: { place: "hut" | "cave"; island: number } | null) => void;
  startSleep: (where: "hut" | "fire") => void;
  endSleep: () => void;
  /** Touch stick direction, each axis -1..1. */
  stick: { x: number; y: number };
  /** Touch button presses, counted so the scene can tell a new press from an old one. */
  acts: number;
  fires: number;
  setStick: (x: number, y: number) => void;
  pressAct: () => void;
  pressFire: () => void;
  setAtDock: (v: boolean) => void;
  setPrompt: (p: string | null) => void;
  setProgress: (p: number | null) => void;
}

export const useHud = create<Hud>((set) => ({
  prompt: null,
  progress: null,
  atDock: false,
  nearFire: false,
  setNearFire: (nearFire) => set((s) => (s.nearFire === nearFire ? s : { nearFire })),
  hurtAt: 0,
  setHurt: () => set({ hurtAt: Date.now() }),
  gemFound: null,
  setGemFound: (gemFound) => set({ gemFound }),
  sleep: null,
  returnTo: null,
  resume: null,
  setResume: (resume) => set({ resume }),
  fps: 0,
  setFps: (fps) => set((st) => (st.fps === fps ? st : { fps })),
  setReturnTo: (returnTo) => set({ returnTo }),
  startSleep: (where) => set((s) => (s.sleep ? s : { sleep: { where, at: Date.now() } })),
  endSleep: () => set({ sleep: null }),
  stick: { x: 0, y: 0 },
  acts: 0,
  fires: 0,
  setStick: (x, y) => set({ stick: { x, y } }),
  pressAct: () => set((s) => ({ acts: s.acts + 1 })),
  pressFire: () => set((s) => ({ fires: s.fires + 1 })),
  setAtDock: (atDock) => set((s) => (s.atDock === atDock ? s : { atDock })),
  setPrompt: (prompt) => set((s) => (s.prompt === prompt ? s : { prompt })),
  setProgress: (progress) => set({ progress }),
}));
