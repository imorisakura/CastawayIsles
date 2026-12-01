"use client";

import { useEffect } from "react";
import { useHud } from "@/game/hud";
import { QUALITY_INFO, useSettings, type FpsCap, type Quality } from "@/game/settings";
import { AudioToggles } from "./AudioToggles";

const QUALITIES: Quality[] = ["low", "normal", "hd", "ultra"];
const FPS: FpsCap[] = [60, 120];

/** Graphics quality, frame rate, FPS counter and audio. Changes apply right away. */
export function SettingsPanel() {
  const { open, quality, fps, showFps, setOpen, setQuality, setFps, setShowFps } = useSettings();
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, setOpen]);
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-ink/55 p-3" onMouseDown={(e) => e.target === e.currentTarget && setOpen(false)}>
      <section role="dialog" aria-modal="true" aria-label="Settings" className="plank w-[min(94vw,560px)] p-4 pt-5">
        <header className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-2xl text-cloth [text-shadow:2px_2px_0_var(--color-ink)]">Settings</h2>
          <button className="board board-cloth !min-h-9 !px-3" onClick={() => setOpen(false)} aria-label="Close settings">
            Esc
          </button>
        </header>

        <div className="cloth p-3">
          <h3 className="text-lg">Graphics</h3>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4" role="radiogroup" aria-label="Graphics quality">
            {QUALITIES.map((q) => (
              <button key={q} role="radio" aria-checked={quality === q} className={`board ${quality === q ? "board-sun" : "board-cloth"} !min-h-10`} onClick={() => setQuality(q)}>
                {QUALITY_INFO[q].label}
              </button>
            ))}
          </div>
          <p className="mt-2 text-sm leading-snug">{QUALITY_INFO[quality].note}</p>
        </div>

        <div className="cloth mt-3 p-3">
          <h3 className="text-lg">Frame rate</h3>
          <div className="mt-2 flex flex-wrap items-center gap-2" role="radiogroup" aria-label="Frame rate limit">
            {FPS.map((f) => (
              <button key={f} role="radio" aria-checked={fps === f} className={`board ${fps === f ? "board-sun" : "board-cloth"} !min-h-10`} onClick={() => setFps(f)}>
                {f} FPS
              </button>
            ))}
            <button role="switch" aria-checked={showFps} className={`board ${showFps ? "board-sea" : "board-cloth"} !min-h-10`} onClick={() => setShowFps(!showFps)}>
              Show FPS {showFps ? "on" : "off"}
            </button>
          </div>
          <p className="mt-2 text-sm leading-snug">120 FPS needs a screen that refreshes at 120 Hz or more; otherwise the game runs at your screen&apos;s rate.</p>
        </div>

        <div className="cloth mt-3 p-3">
          <h3 className="text-lg">Audio</h3>
          <AudioToggles className="mt-2" />
        </div>
      </section>
    </div>
  );
}

/** A gear button that opens Settings. */
export function SettingsButton({ className = "" }: { className?: string }) {
  const setOpen = useSettings((s) => s.setOpen);
  return (
    <button className={`board board-cloth !min-h-8 !px-2 text-sm ${className}`} onClick={() => setOpen(true)} aria-label="Open settings">
      <svg viewBox="0 0 12 12" width="16" height="16" aria-hidden="true" shapeRendering="crispEdges">
        <path d="M5 0h2v2h1l1-1 2 2-1 1v1h2v2h-2v1l1 1-2 2-1-1H7v2H5v-2H4l-1 1-2-2 1-1V7H0V5h2V4L1 3l2-2 1 1h1zM5 4v4h2V4z" fill="currentColor" />
      </svg>
      Settings
    </button>
  );
}

/** Live frame rate in the corner when Show FPS is on. */
export function FpsBadge() {
  const show = useSettings((s) => s.showFps);
  const fps = useHud((s) => s.fps);
  if (!show) return null;
  return (
    <p className="pointer-events-none fixed bottom-3 right-3 z-20 bg-ink/85 px-2 py-1 font-pixel text-sm text-sand-light tabular-nums" aria-live="off">
      {fps} FPS
    </p>
  );
}
