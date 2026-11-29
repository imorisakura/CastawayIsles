"use client";

import { useRef, useState } from "react";
import { useHud } from "@/game/hud";

const PAD = 120;
const DEAD = 0.25;

/**
 * On-screen stick and action buttons for touch screens. Hidden where the main pointer is fine
 * (mouse and keyboard), so desktop play is unchanged.
 */
export function TouchControls() {
  const setStick = useHud((s) => s.setStick);
  const pressAct = useHud((s) => s.pressAct);
  const pressFire = useHud((s) => s.pressFire);
  const prompt = useHud((s) => s.prompt);
  const pad = useRef<HTMLDivElement>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });

  const move = (e: React.PointerEvent) => {
    const r = pad.current!.getBoundingClientRect();
    let x = (e.clientX - (r.left + r.width / 2)) / (r.width / 2);
    let y = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
    const m = Math.hypot(x, y);
    if (m > 1) {
      x /= m;
      y /= m;
    }
    setKnob({ x, y });
    if (m < DEAD) setStick(0, 0);
    else setStick(x, y);
  };
  const release = () => {
    setKnob({ x: 0, y: 0 });
    setStick(0, 0);
  };

  return (
    <div className="pointer-events-none absolute inset-x-3 bottom-20 hidden items-end justify-between pointer-coarse:flex">
      <div
        ref={pad}
        role="presentation"
        className="plank pointer-events-auto relative touch-none rounded-full"
        style={{ width: PAD, height: PAD }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          move(e);
        }}
        onPointerMove={(e) => e.buttons && move(e)}
        onPointerUp={release}
        onPointerCancel={release}
      >
        <span
          className="cloth absolute size-12 rounded-full shadow-[2px_2px_0_var(--color-ink)]"
          style={{
            left: PAD / 2 - 24 + knob.x * (PAD / 2 - 24),
            top: PAD / 2 - 24 + knob.y * (PAD / 2 - 24),
          }}
        />
      </div>
      <div className="pointer-events-auto flex flex-col items-end gap-2">
        <button className="board board-cloth touch-none px-3 text-sm" onPointerDown={pressFire} aria-label="Build campfire">
          Fire
        </button>
        <button
          className={`board ${prompt ? "board-sun" : "board-cloth"} size-16 touch-none justify-center text-lg`}
          onPointerDown={pressAct}
          aria-label="Act"
        >
          Act
        </button>
      </div>
    </div>
  );
}
