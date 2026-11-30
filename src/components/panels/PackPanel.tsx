"use client";

import { ITEMS, SKILLS, SKILL_XP, levelOf, type ItemId, type Skill } from "@/game/data";
import { useGame } from "@/game/store";
import { Plank, Sprite } from "../ui";

export function PackPanel() {
  const inventory = useGame((s) => s.inventory);
  const consume = useGame((s) => s.consume);
  const skills = useGame((s) => s.skills);
  const close = () => useGame.getState().setPanel(null);
  const items = (Object.entries(inventory) as [ItemId, number][]).filter(([, n]) => n > 0);

  return (
    <Plank title="Pack" onClose={close} className="w-[min(92vw,600px)]">
      <ul className="mb-3 grid gap-2 sm:grid-cols-3" aria-label="Skills">
        {(Object.keys(SKILLS) as Skill[]).map((k) => {
          const xp = skills[k];
          const lvl = levelOf(xp);
          const lo = lvl > 1 ? SKILL_XP[lvl - 2] : 0;
          const hi = SKILL_XP[lvl - 1];
          const pct = hi ? ((xp - lo) / (hi - lo)) * 100 : 100;
          return (
            <li key={k} className="cloth p-2 text-sm">
              <p className="flex justify-between font-bold">
                <span>{SKILLS[k].label}</span>
                <span className="tabular-nums">Lv {lvl}</span>
              </p>
              <span className="bar mt-1 block">
                <span style={{ width: `${pct}%`, background: "var(--color-leaf)" }} />
              </span>
              <p className="mt-1 text-xs leading-snug">
                {lvl > 1 ? `${Math.round(SKILLS[k].per * (lvl - 1) * 100)}% ${SKILLS[k].perk}` : `Level up for ${SKILLS[k].perk}`}
              </p>
            </li>
          );
        })}
      </ul>
      {items.length === 0 ? (
        <p className="cloth p-3">Your pack is empty. Gather driftwood, rocks and berries on the beach.</p>
      ) : (
        <ul className="grid max-h-[46vh] grid-cols-2 gap-2 overflow-y-auto pr-1 sm:grid-cols-3">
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
                  <button className={`board ${def.risk ? "board-cloth" : "board-sun"} mt-auto !min-h-8 text-sm`} onClick={() => consume(id)}>
                    {def.food.thirst && !def.food.hunger ? "Drink" : def.risk ? "Eat raw" : "Eat"}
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
