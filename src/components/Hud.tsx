"use client";

import { useEffect } from "react";
import { DAY_SECONDS, ISLANDS, BOATS } from "@/game/data";
import { useHud } from "@/game/hud";
import { isNight, useGame, type Panel } from "@/game/store";
import { TouchControls } from "./TouchControls";
import { Sprite } from "./ui";
import { WalletChip } from "./WalletChip";

const STATS = [
  { key: "health", label: "Health", icon: "item_ration", color: "var(--color-coral)" },
  { key: "hunger", label: "Food", icon: "item_coconut", color: "var(--color-sunset)" },
  { key: "thirst", label: "Water", icon: "item_water_flask", color: "var(--color-shallow)" },
  { key: "energy", label: "Energy", icon: "campfire_0", color: "var(--color-palm)" },
] as const;

const KEYS: Record<string, Panel> = { i: "pack", tab: "pack", c: "craft", m: "chart" };

export function Hud() {
  const stats = useGame((s) => s.stats);
  const island = useGame((s) => s.island);
  const day = useGame((s) => s.day);
  const clock = useGame((s) => s.clock);
  const boat = useGame((s) => s.boat);
  const log = useGame((s) => s.log);
  const panel = useGame((s) => s.panel);
  const setPanel = useGame((s) => s.setPanel);
  const sailing = useGame((s) => s.sailing);
  const prompt = useHud((s) => s.prompt);
  const progress = useHud((s) => s.progress);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      const k = e.key.toLowerCase();
      if (k === "escape" && useGame.getState().panel) {
        useGame.getState().setPanel(null);
        return;
      }
      if (k in KEYS && !useGame.getState().sailing) {
        e.preventDefault();
        useGame.getState().setPanel(KEYS[k]);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const hour = Math.floor(((clock / DAY_SECONDS) * 24 + 6) % 24);
  const night = isNight(clock);

  if (sailing) return null;

  return (
    <div className="pointer-events-none fixed inset-0 z-10 p-3 text-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="plank pointer-events-auto w-56 p-3 pt-4">
          <ul className="space-y-1.5">
            {STATS.map((s) => {
              const v = Math.round(stats[s.key]);
              const low = v < 25;
              return (
                <li key={s.key} className="flex items-center gap-2" title={s.label}>
                  <Sprite name={s.icon} size={18} />
                  <span className="w-12 font-semibold">{s.label}</span>
                  <span className="relative h-3 flex-1 border-2 border-ink bg-ink/60">
                    <span className="absolute inset-y-0 left-0" style={{ width: `${v}%`, background: s.color }} />
                  </span>
                  <span className={`w-7 text-right tabular-nums ${low ? "font-bold text-coral" : ""}`}>{v}</span>
                </li>
              );
            })}
          </ul>
        </div>
        <div className="flex flex-col items-end gap-2">
          <div className="plank pointer-events-auto p-2 px-3 pt-3 text-right">
            <p className="font-bold">{ISLANDS[island].name}</p>
            <p className="tabular-nums">
              Day {day}, {String(hour).padStart(2, "0")}:00 {night ? "night" : ""}
            </p>
            <p>Boat: {BOATS[boat]}</p>
          </div>
          <WalletChip />
        </div>
      </div>

      {/* Action prompt and harvest progress */}
      {!panel && !sailing && (prompt || progress !== null) && (
        <div className="absolute inset-x-0 bottom-24 flex justify-center pointer-coarse:bottom-52">
          <div className="cloth px-3 py-2 font-semibold shadow-[3px_3px_0_var(--color-ink)]">
            {progress !== null ? (
              <span className="flex items-center gap-2">
                Working
                <span className="relative inline-block h-3 w-32 border-2 border-ink">
                  <span className="absolute inset-y-0 left-0 bg-sunset" style={{ width: `${progress * 100}%` }} />
                </span>
              </span>
            ) : prompt?.startsWith("E: ") ? (
              <>
                <span className="pointer-coarse:hidden">E</span>
                <span className="hidden pointer-coarse:inline">Act</span>
                {prompt.slice(1)}
              </>
            ) : (
              prompt
            )}
          </div>
        </div>
      )}

      {/* Log */}
      <ul className="absolute bottom-20 left-3 max-w-sm space-y-1 pointer-coarse:bottom-68" aria-live="polite">
        {log.slice(0, 3).map((l, i) => (
          <li
            key={l.id}
            className={`bg-ink/85 px-2 py-1 text-sm ${l.tone === "good" ? "text-sand" : l.tone === "bad" ? "text-coral" : "text-cloth"}`}
            style={{ opacity: 1 - i * 0.25 }}
          >
            {l.text}
          </li>
        ))}
      </ul>

      {!panel && <TouchControls />}

      {/* Hotbar */}
      <nav className="pointer-events-auto absolute inset-x-0 bottom-3 flex justify-center gap-2" aria-label="Panels">
        {(
          [
            ["pack", "Pack", "I", "item_rope"],
            ["craft", "Craft", "C", "item_stone_axe"],
            ["chart", "Chart", "M", "item_compass"],
          ] as const
        ).map(([p, label, key, icon]) => (
          <button key={p} onClick={() => setPanel(p)} aria-pressed={panel === p} className={`board ${panel === p ? "board-sun" : "board-cloth"}`}>
            <Sprite name={icon} size={20} />
            {label}
            <span className="text-xs opacity-60 pointer-coarse:hidden">{key}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
