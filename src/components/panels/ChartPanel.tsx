"use client";

import { BOATS, ISLANDS } from "@/game/data";
import { useHud } from "@/game/hud";
import { useGame } from "@/game/store";
import { IslandMap, Plank } from "../ui";

/** Sea chart on sailcloth: the four islands, the route between them, and Sail at the dock. */
export function ChartPanel() {
  const island = useGame((s) => s.island);
  const boat = useGame((s) => s.boat);
  const weather = useGame((s) => s.weather);
  const reached = useGame((s) => s.tally.reached);
  const atDock = useHud((s) => s.atDock);
  const { sail, say } = useGame.getState();
  const close = () => useGame.getState().setPanel(null);

  return (
    <Plank title="Sea chart" onClose={close} className="w-[min(94vw,720px)]">
      <div
        className="relative aspect-[16/9] w-full overflow-hidden border-2 border-bark"
        style={{
          background:
            "repeating-linear-gradient(0deg, transparent 0 23px, rgba(29,95,147,0.18) 23px 24px), repeating-linear-gradient(90deg, transparent 0 23px, rgba(29,95,147,0.18) 23px 24px), #9fd0d8",
        }}
        aria-label="Chart of the four islands"
      >
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden="true">
          {ISLANDS.slice(1).map((d, i) => (
            <line key={d.id} x1={ISLANDS[i].chart.x} y1={ISLANDS[i].chart.y} x2={d.chart.x} y2={d.chart.y} stroke="#5c3a20" strokeWidth="0.7" strokeDasharray="2 1.6" vectorEffect="non-scaling-stroke" />
          ))}
        </svg>
        {/* Compass rose */}
        <div className="absolute right-3 bottom-3 grid size-12 place-items-center border-2 border-bark bg-cloth text-xs font-bold text-bark" aria-hidden="true">
          N
        </div>
        {ISLANDS.map((d) => {
          const here = d.id === island;
          const known = reached.includes(d.id);
          return (
            <div key={d.id} className="absolute w-[22%] -translate-x-1/2 -translate-y-1/2 text-center" style={{ left: `${d.chart.x}%`, top: `${d.chart.y}%` }}>
              <IslandMap id={d.id} className={`w-full ${boat < d.needsBoat ? "opacity-60 grayscale-[60%]" : ""}`} />
              <p className={`mt-0.5 inline-block px-1 text-xs whitespace-nowrap ${here ? "bg-sunset text-ink" : "bg-ink/85 text-cloth"}`}>
                {d.name}
                {here ? ", you are here" : known ? "" : ", uncharted"}
              </p>
            </div>
          );
        })}
      </div>
      {weather === "storm" && <p className="cloth mt-3 p-2 text-sm text-[#8a1f24]">A storm is blowing. The sea is too rough to sail until the weather turns.</p>}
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
                disabled={here || !can || !atDock || weather === "storm"}
                title={here ? "You are here" : !can ? `Needs ${BOATS[d.needsBoat]}` : !atDock ? "Stand at the end of the dock" : undefined}
                onClick={() => {
                  const r = sail(d.id);
                  if (r !== "ok") say(r, "bad");
                }}
              >
                {here ? "Here" : !can ? "Locked" : weather === "storm" ? "Storm" : atDock ? "Sail" : "Go to dock"}
              </button>
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-xs">Crossings cost food, water and energy. Pack fish, coconuts or rations before you sail.</p>
    </Plank>
  );
}
