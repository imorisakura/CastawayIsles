"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

/** Music and sound effects switches, remembered in this browser. */
export const useAudioPrefs = create<{ music: boolean; sfx: boolean; setMusic: (v: boolean) => void; setSfx: (v: boolean) => void }>()(
  persist(
    (set) => ({
      music: true,
      sfx: true,
      setMusic: (music) => set({ music }),
      setSfx: (sfx) => set({ sfx }),
    }),
    { name: "castaway-audio" },
  ),
);
