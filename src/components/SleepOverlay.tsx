"use client";

import { useEffect, useRef, useState } from "react";
import { DAY_SECONDS } from "@/game/data";
import { useHud } from "@/game/hud";
import { isNight, useGame } from "@/game/store";
import { sfx } from "@/game/audio";

const CLOSE = 1100;
const DARK = 1500;
const OPEN = 1200;

/** How closed the eyes are (0 open, 1 shut) at time t: heavy blinks, then shut; later a groggy opening. */
function lids(t: number) {
  const ease = (a: number, b: number, u: number) => a + (b - a) * (u * u * (3 - 2 * u));
  if (t < CLOSE) {
    const u = t / CLOSE;
    if (u < 0.3) return ease(0, 0.55, u / 0.3);
    if (u < 0.45) return ease(0.55, 0.3, (u - 0.3) / 0.15);
    return ease(0.3, 1, (u - 0.45) / 0.55);
  }
  if (t < CLOSE + DARK) return 1;
  const u = (t - CLOSE - DARK) / OPEN;
  if (u < 0.35) return ease(1, 0.45, u / 0.35);
  if (u < 0.5) return ease(0.45, 0.7, (u - 0.35) / 0.15);
  return ease(0.7, 0, Math.min(1, (u - 0.5) / 0.5));
}

/**
 * Sleeping at the hut or a campfire: the eyes close, the night passes in the dark, and you
 * wake up in daylight. The world is frozen while it plays.
 */
export function SleepOverlay() {
  const sleep = useHud((s) => s.sleep);
  const [t, setT] = useState(0);
  const [plan, setPlan] = useState<{ long: boolean; day: number } | null>(null);
  const done = useRef(false);

  useEffect(() => {
    if (!sleep) return;
    done.current = false;
    const g = useGame.getState();
    const long = sleep.where === "fire" || g.clock > DAY_SECONDS * 0.6 || isNight(g.clock);
    setPlan({ long, day: g.day + (long && g.clock > DAY_SECONDS * 0.06 ? 1 : 0) });
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const speed = reduced ? 3 : 1;
    let raf = 0;
    let woke = false;
    sfx("sleep");
    const start = performance.now();
    const loop = (now: number) => {
      const el = (now - start) * speed;
      setT(el);
      if (el >= CLOSE + DARK && !woke) {
        woke = true;
        sfx("wake");
      }
      if (el >= CLOSE && !done.current) {
        done.current = true;
        if (sleep.where === "hut") useGame.getState().sleepHut();
        else useGame.getState().rest();
      }
      if (el < CLOSE + DARK + OPEN + 1700) raf = requestAnimationFrame(loop);
      else useHud.getState().endSleep();
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [sleep]);

  if (!sleep || !plan) return null;
  // Stepped so the lids move like the rest of the pixel world.
  const p = Math.round(lids(t) * 24) / 24;
  const awake = t > CLOSE + DARK + OPEN;
  const lid = "absolute inset-x-[-10%] bg-[#05070b]";
  return (
    <div className="pointer-events-auto fixed inset-0 z-50 overflow-hidden" aria-live="polite">
      <div className={`${lid} top-0`} style={{ height: `${p * 52}%`, borderRadius: "0 0 50% 50% / 0 0 38% 38%", boxShadow: "0 6px 0 rgba(5,7,11,0.45)" }} />
      <div className={`${lid} bottom-0`} style={{ height: `${p * 52}%`, borderRadius: "50% 50% 0 0 / 38% 38% 0 0", boxShadow: "0 -6px 0 rgba(5,7,11,0.45)" }} />
      {t > CLOSE - 150 && t < CLOSE + DARK + 250 && (
        <div className="absolute inset-0 grid place-items-center text-center">
          <div>
            <p className="font-pixel text-4xl text-sand-light">
              Z<span className="opacity-80">z</span>
              <span className="opacity-60">z</span>
            </p>
            <p className="mt-2 text-lg text-foam/90">{plan.long ? "Sleeping until morning" : "Napping in the shade"}</p>
          </div>
        </div>
      )}
      {awake && (
        <p className="font-pixel absolute inset-x-0 top-[22%] text-center text-3xl text-cloth [text-shadow:3px_3px_0_var(--color-ink)]">
          {plan.long ? `Good morning, day ${plan.day}` : "Two hours later"}
        </p>
      )}
    </div>
  );
}
