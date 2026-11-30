"use client";

import { ISLANDS } from "@/game/data";
import { useGame } from "@/game/store";
import { Diorama } from "./landing/Diorama";
import { useEffect } from "react";
import { setMood, sfx } from "@/game/audio";

export function EndScreen() {
  const screen = useGame((s) => s.screen);
  const day = useGame((s) => s.day);
  const island = useGame((s) => s.island);
  const newGame = useGame((s) => s.newGame);
  const setScreen = useGame((s) => s.setScreen);
  useEffect(() => {
    if (screen === "rescued") {
      setMood("title");
      sfx("fanfare");
    } else if (screen === "dead") setMood("sleep");
  }, [screen]);
  if (screen !== "rescued" && screen !== "dead") return null;
  const rescued = screen === "rescued";
  return (
    <div className="fixed inset-0 z-40 grid place-items-center p-4">
      <Diorama className="fixed inset-0" />
      <div className="plank relative w-full max-w-md p-5 pt-6 text-center">
        <h2 className="text-3xl font-bold">{rescued ? "Rescued!" : "Lost at sea"}</h2>
        <p className="cloth mt-3 p-3">
          {rescued
            ? `A passing ship saw the beacon on ${ISLANDS[3].name}. You survived ${day} day${day === 1 ? "" : "s"}.`
            : `You did not make it past day ${day} on ${ISLANDS[island].name}. Keep food and water above zero.`}
        </p>
        <div className="mt-4 flex justify-center gap-2">
          <button className="board board-sun" onClick={newGame} autoFocus>
            New game
          </button>
          <button className="board board-cloth" onClick={() => setScreen("title")}>
            Title screen
          </button>
        </div>
      </div>
    </div>
  );
}
