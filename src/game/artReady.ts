"use client";

import { create } from "zustand";

/** Flips to true once prepareArt has painted every sprite, so UI sprites can draw. */
export const useArtReady = create<{ ready: boolean; set: () => void }>((set) => ({ ready: false, set: () => set({ ready: true }) }));
