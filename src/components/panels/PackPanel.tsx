"use client";

import { ITEMS, type ItemId } from "@/game/data";
import { useGame } from "@/game/store";
import { Plank, Sprite } from "../ui";

export function PackPanel() {
  const inventory = useGame((s) => s.inventory);
  const consume = useGame((s) => s.consume);
  const close = () => useGame.getState().setPanel(null);
  const items = (Object.entries(inventory) as [ItemId, number][]).filter(([, n]) => n > 0);

  return (
    <Plank title="Pack" onClose={close} className="w-[min(92vw,560px)]">
      {items.length === 0 ? (
        <p className="cloth p-3">Your pack is empty. Gather driftwood, rocks and berries on the beach.</p>
      ) : (
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {items.map(([id, n]) => {
            const def = ITEMS[id];
            return (
              <li key={id} className="cloth flex flex-col gap-1 p-2">
                <div className="flex items-center gap-2">
                  <Sprite name={`item_${id}`} size={32} />
                  <div>
                    <p className="font-bold leading-tight">{def.name}</p>
                    <p className="tabular-nums">x{n}</p>
                  </div>
                </div>
                <p className="text-xs leading-snug">{def.desc}</p>
                {def.food && (
                  <button className="board board-sun mt-auto !min-h-8 text-sm" onClick={() => consume(id)}>
                    {def.food.thirst && !def.food.hunger ? "Drink" : "Eat"}
                  </button>
                )}
                {id === "campfire_kit" && <p className="mt-auto text-xs font-semibold">Press F on sand or grass to build it.</p>}
              </li>
            );
          })}
        </ul>
      )}
    </Plank>
  );
}
