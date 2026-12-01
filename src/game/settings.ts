"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

export type Quality = "low" | "normal" | "hd" | "ultra";
export type FpsCap = 60 | 120;

/** Graphics and frame rate, remembered in this browser. */
export const useSettings = create<{
  quality: Quality;
  fps: FpsCap;
  showFps: boolean;
  open: boolean;
  setQuality: (q: Quality) => void;
  setFps: (f: FpsCap) => void;
  setShowFps: (v: boolean) => void;
  setOpen: (v: boolean) => void;
}>()(
  persist(
    (set) => ({
      quality: "normal",
      fps: 60,
      showFps: false,
      open: false,
      setQuality: (quality) => set({ quality }),
      setFps: (fps) => set({ fps }),
      setShowFps: (showFps) => set({ showFps }),
      setOpen: (open) => set({ open }),
    }),
    { name: "castaway-settings", partialize: ({ quality, fps, showFps }) => ({ quality, fps, showFps }) },
  ),
);

export interface Profile {
  /** Canvas pixels per CSS pixel. Below 1 renders smaller and scales up; above 1 uses high-density screens. */
  renderScale: number;
  /** Milliseconds per frame of the animated water. */
  waterMs: number;
  clouds: boolean;
  castShadows: boolean;
  /** Palms and grass swaying in the wind. */
  sway: boolean;
  /** Gulls, fireflies, footprints, bats. */
  life: boolean;
  /** Rain and particle density. */
  particles: number;
}

export const QUALITY_INFO: Record<Quality, { label: string; note: string }> = {
  low: { label: "Low", note: "Half resolution, no cloud or cast shadows, no wildlife extras. For older phones and laptops." },
  normal: { label: "Normal", note: "Full resolution with every effect. The default." },
  hd: { label: "HD", note: "Renders at your screen's pixel density (up to 2x) for crisper pixels and smoother motion." },
  ultra: { label: "Ultra HD", note: "Up to 3x pixel density, fastest water, densest rain and particles. Needs a strong GPU." },
};

export function profile(q: Quality): Profile {
  const dpr = typeof window === "undefined" ? 1 : window.devicePixelRatio || 1;
  switch (q) {
    case "low":
      return { renderScale: 0.5, waterMs: 320, clouds: false, castShadows: false, sway: false, life: false, particles: 0.5 };
    case "hd":
      return { renderScale: Math.max(1, Math.min(dpr, 2)), waterMs: 150, clouds: true, castShadows: true, sway: true, life: true, particles: 1 };
    case "ultra":
      return { renderScale: Math.max(1, Math.min(dpr, 3)), waterMs: 110, clouds: true, castShadows: true, sway: true, life: true, particles: 1.6 };
    default:
      return { renderScale: 1, waterMs: 150, clouds: true, castShadows: true, sway: true, life: true, particles: 1 };
  }
}

let cached: { q: Quality; p: Profile } | null = null;
/** The active profile, cheap to call every frame. */
export function currentProfile() {
  const q = useSettings.getState().quality;
  if (!cached || cached.q !== q) cached = { q, p: profile(q) };
  return cached.p;
}
