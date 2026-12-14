"use client";

import { useEffect } from "react";
import { setMood, sfx, unlockAudio } from "@/game/audio";
import { useAudioPrefs } from "@/game/audioPrefs";

/** Note and speaker glyphs drawn as pixel paths, with a slash when off. */
function Glyph({ kind, on }: { kind: "music" | "sfx"; on: boolean }) {
  return (
    <svg viewBox="0 0 12 12" width="16" height="16" aria-hidden="true" shapeRendering="crispEdges">
      {kind === "music" ? (
        <path d="M4 2h6v2H6v5H5v1H3V9H2V8h1V7h2V3H4z M8 4h2v4H9v1H7V8h1z" fill="currentColor" />
      ) : (
        <path d="M1 4h2l3-3h1v10H6L3 8H1z M8 4h1v4H8z M10 3h1v6h-1z" fill="currentColor" />
      )}
      {!on && <path d="M1 10L10 1l1 1-9 9z" fill="var(--color-coral)" />}
    </svg>
  );
}

/** Music and Sound switches. Remembered per browser. */
export function AudioToggles({ className = "" }: { className?: string }) {
  const music = useAudioPrefs((s) => s.music);
  const fx = useAudioPrefs((s) => s.sfx);
  const { setMusic, setSfx } = useAudioPrefs.getState();
  return (
    <div className={`flex gap-2 ${className}`}>
      <button
        className={`board ${music ? "board-cloth" : "board-sea"} !min-h-8 !px-2 text-sm whitespace-nowrap`}
        aria-pressed={music}
        title={music ? "Turn music off" : "Turn music on"}
        onClick={() => {
          unlockAudio();
          setMusic(!music);
        }}
      >
        <Glyph kind="music" on={music} />
        Music {music ? "on" : "off"}
      </button>
      <button
        className={`board ${fx ? "board-cloth" : "board-sea"} !min-h-8 !px-2 text-sm whitespace-nowrap`}
        aria-pressed={fx}
        title={fx ? "Turn sound effects off" : "Turn sound effects on"}
        onClick={() => {
          unlockAudio();
          setSfx(!fx);
        }}
      >
        <Glyph kind="sfx" on={fx} />
        Sound {fx ? "on" : "off"}
      </button>
    </div>
  );
}

/**
 * Starts audio on the first click, tap or key (browsers forbid it earlier), plays a soft click
 * for every board button, and sets the title music until the game takes over.
 */
export function AudioBoot() {
  useEffect(() => {
    setMood("title");
    const start = () => unlockAudio();
    const click = (e: Event) => {
      if ((e.target as HTMLElement)?.closest?.(".board")) sfx("click");
    };
    window.addEventListener("pointerdown", start);
    window.addEventListener("keydown", start);
    window.addEventListener("click", click);
    return () => {
      window.removeEventListener("pointerdown", start);
      window.removeEventListener("keydown", start);
      window.removeEventListener("click", click);
    };
  }, []);
  return null;
}
