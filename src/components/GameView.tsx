"use client";

import { useEffect, useRef } from "react";
import type * as Phaser from "phaser";
import { useHud } from "@/game/hud";
import { profile, useSettings } from "@/game/settings";
import { useGame } from "@/game/store";

/**
 * Mounts the Phaser game while playing; React panels sit on top. The canvas is rendered at the
 * graphics setting's scale (half size on Low, the screen's pixel density on HD and Ultra HD) and
 * displayed at the window size, capped at the chosen frame rate. Changing either restarts the
 * canvas in place: the castaway stays where they were.
 */
export function GameView({ mod }: { mod: typeof import("@/game/scenes") }) {
  const ref = useRef<HTMLDivElement>(null);
  const screen = useGame((s) => s.screen);
  const quality = useSettings((s) => s.quality);
  const fps = useSettings((s) => s.fps);
  const scale = profile(quality).renderScale;

  useEffect(() => {
    if (screen !== "play" || !ref.current) return;
    let game: Phaser.Game | null = null;
    let alive = true;
    const fit = () => {
      if (!game || !ref.current) return;
      game.scale.resize(Math.round(ref.current.clientWidth * scale), Math.round(ref.current.clientHeight * scale));
    };
    import("phaser").then((P) => {
      if (!alive || !ref.current) return;
      const g = useGame.getState();
      game = new P.Game(mod.makeConfig(ref.current, { fps, renderScale: scale, first: g.sailing ? "sail" : g.inside ? "interior" : "island" }));
      window.addEventListener("resize", fit);
    });
    return () => {
      alive = false;
      window.removeEventListener("resize", fit);
      const pos = mod.lastPlayerPos();
      if (pos && !useGame.getState().inside) useHud.getState().setResume(pos);
      game?.destroy(true);
    };
  }, [screen, mod, scale, fps]);

  return <div ref={ref} className="fixed inset-0 overflow-hidden" aria-label="Island view" />;
}
