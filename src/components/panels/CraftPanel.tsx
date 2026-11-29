"use client";

import { ITEMS, RECIPES, type ItemId } from "@/game/data";
import { count, useGame } from "@/game/store";
import { Plank, Sprite } from "../ui";

const ICON: Record<string, string> = { raft: "raft", sailboat: "sailboat", outrigger: "outrigger", beacon: "beacon_lit" };

export function CraftPanel() {
  const inventory = useGame((s) => s.inventory);
  useGame((s) => s.boat);
  useGame((s) => s.island);
  const { craft, canCraft, say } = useGame.getState();
  const close = () => useGame.getState().setPanel(null);

  return (
    <Plank title="Craft" onClose={close} className="w-[min(94vw,640px)]">
      <ul className="max-h-[60vh] space-y-2 overflow-y-auto pr-1">
        {RECIPES.map((r) => {
          const check = canCraft(r);
          return (
            <li key={r.id} className="cloth flex items-center gap-3 p-2">
              <Sprite name={ICON[r.makes] ?? `item_${r.makes}`} size={ICON[r.makes] ? 48 : 32} />
              <div className="min-w-0 flex-1">
                <p className="font-bold">{r.label}</p>
                <p className="text-xs">{r.desc}</p>
                <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs">
                  {(Object.entries(r.needs) as [ItemId, number][]).map(([item, n]) => {
                    const have = count(inventory, item);
                    return (
                      <span key={item} className={`inline-flex items-center gap-1 tabular-nums ${have >= n ? "" : "text-coral"}`}>
                        <Sprite name={`item_${item}`} size={14} />
                        {Math.min(have, n)}/{n} {ITEMS[item].name.toLowerCase()}
                      </span>
                    );
                  })}
                </p>
              </div>
              <button
                className="board board-sun !min-h-9 shrink-0 text-sm"
                disabled={!check.ok}
                title={check.reason}
                onClick={() => {
                  const res = craft(r.id);
                  if (res !== "ok") say(res, "bad");
                }}
              >
                {check.ok ? (r.makes === "beacon" ? "Light" : "Build") : check.reason}
              </button>
            </li>
          );
        })}
      </ul>
    </Plank>
  );
}
