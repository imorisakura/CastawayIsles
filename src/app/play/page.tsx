"use client";

import { useCallback, useState } from "react";
import { EndScreen } from "@/components/EndScreen";
import { AudioBoot } from "@/components/AudioToggles";
import { FpsBadge, SettingsPanel } from "@/components/SettingsPanel";
import { GemFound } from "@/components/GemFound";
import { SleepOverlay } from "@/components/SleepOverlay";
import { GameView } from "@/components/GameView";
import { Hud } from "@/components/Hud";
import { TitleScreen } from "@/components/TitleScreen";
import { ChartPanel } from "@/components/panels/ChartPanel";
import { CraftPanel } from "@/components/panels/CraftPanel";
import { PackPanel } from "@/components/panels/PackPanel";
import { ShopPanel } from "@/components/panels/ShopPanel";
import { TasksPanel } from "@/components/panels/TasksPanel";
import { useGame } from "@/game/store";

type ScenesModule = typeof import("@/game/scenes");

export default function Home() {
  const [mod, setMod] = useState<ScenesModule | null>(null);
  const onPhaser = useCallback((m: ScenesModule) => setMod(m), []);
  const screen = useGame((s) => s.screen);
  const panel = useGame((s) => s.panel);

  return (
    <main className="h-dvh overflow-hidden">
      <AudioBoot />
      <TitleScreen onPhaser={onPhaser} />
      {screen === "play" && mod && (
        <>
          <GameView mod={mod} />
          <Hud />
          <GemFound />
          <SleepOverlay />
          {panel && (
            <div
              className="fixed inset-0 z-30 grid place-items-center bg-ink/45 p-3"
              onMouseDown={(e) => e.target === e.currentTarget && useGame.getState().setPanel(null)}
            >
              {panel === "pack" && <PackPanel />}
              {panel === "craft" && <CraftPanel />}
              {panel === "chart" && <ChartPanel />}
              {panel === "shop" && <ShopPanel />}
              {panel === "tasks" && <TasksPanel />}
            </div>
          )}
        </>
      )}
      <EndScreen />
      <SettingsPanel />
      <FpsBadge />
    </main>
  );
}
