"use client";

import { BOATS, ISLANDS } from "@/game/data";
import { useHud } from "@/game/hud";
import { useGame } from "@/game/store";
import { Plank } from "../ui";

/** Sea chart: the four islands, which boat each crossing needs, and the Sail button at the dock. */
export function ChartPanel() {
  const island = useGame((s) => s.island);
  const boat = useGame((s) => s.boat);
  const atDock = useHud((s) => s.atDock);
  const { sail, say } = useGame.getState();
  const close = () => useGame.getState().setPanel(null);

  return (
    <Plank title="Sea chart" onClose={close} className="w-[min(94vw,680px)]">
      <div className="relative aspect-[16/9] w-full border-2 border-bark bg-shallow" aria-label="Chart of the four islands">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden="true">
          {ISLANDS.slice(1).map((d, i) => (
            <line key={d.id} x1={ISLANDS[i].chart.x} y1={ISLANDS[i].chart.y} x2={d.chart.x} y2={d.chart.y} stroke="var(--color-cloth)" strokeWidth="0.6" strokeDasharray="2 2" />
          ))}
        </svg>
        {ISLANDS.map((d) => {
          const here = d.id === island;
          return (
            <div key={d.id} className="absolute -translate-x-1/2 -translate-y-1/2 text-center" style={{ left: `${d.chart.x}%`, top: `${d.chart.y}%` }}>
              <div className={`mx-auto h-6 w-10 border-2 border-ink ${here ? "bg-sunset" : "bg-sand"}`} />
              <p className="mt-1 whitespace-nowrap bg-ink/80 px-1 text-xs text-cloth">{d.name}</p>
            </div>
          );
        })}
      </div>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2">
        {ISLANDS.map((d) => {
          const here = d.id === island;
          const can = boat >= d.needsBoat;
          return (
            <li key={d.id} className="cloth flex items-center justify-between gap-2 p-2 text-sm">
              <div>
                <p className="font-bold">{d.name}</p>
                <p className="text-xs">{d.needsBoat ? `Needs: ${BOATS[d.needsBoat]}` : "Starting island"}</p>
              </div>
              <button
                className="board board-sea !min-h-9 text-sm"
                disabled={here || !can || !atDock}
                title={here ? "You are here" : !can ? `Needs ${BOATS[d.needsBoat]}` : !atDock ? "Stand at the end of the dock" : undefined}
                onClick={() => {
                  const r = sail(d.id);
                  if (r !== "ok") say(r, "bad");
                }}
              >
                {here ? "Here" : !can ? "Locked" : atDock ? "Sail" : "Go to dock"}
              </button>
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-xs">Crossings cost food, water and energy. Pack coconuts or rations before you sail.</p>
    </Plank>
  );
}
