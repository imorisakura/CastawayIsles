"use client";

import { useEffect, useRef } from "react";
import type * as Phaser from "phaser";
import { useGame } from "@/game/store";

/** Mounts the Phaser game while the player is on an island; React panels sit on top. */
export function GameView({ mod }: { mod: typeof import("@/game/scenes") }) {
  const ref = useRef<HTMLDivElement>(null);
  const screen = useGame((s) => s.screen);

  useEffect(() => {
    if (screen !== "play" || !ref.current) return;
    let game: Phaser.Game | null = null;
    let alive = true;
    import("phaser").then((P) => {
      if (!alive || !ref.current) return;
      game = new P.Game(mod.makeConfig(ref.current));
      if (useGame.getState().sailing) game.scene.start("sail");
    });
    return () => {
      alive = false;
      game?.destroy(true);
    };
  }, [screen, mod]);

  return <div ref={ref} className="fixed inset-0" aria-label="Island view" />;
}
