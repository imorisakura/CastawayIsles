"use client";

import { useEffect, useState, type ReactNode } from "react";
import { getArt } from "@/game/art";

/** Renders a painted sprite canvas as a crisp <img>. */
export function Sprite({ name, size = 32, className = "" }: { name: string; size?: number; className?: string }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    const c = getArt(name);
    setSrc(c ? c.toDataURL() : null);
  }, [name]);
  if (!src) return <span style={{ width: size, height: size }} className={`inline-block ${className}`} />;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="" width={size} height={size} className={`inline-block ${className}`} style={{ imageRendering: "pixelated", width: size, height: "auto" }} />;
}

export function Plank({ title, onClose, children, className = "" }: { title: string; onClose?: () => void; children: ReactNode; className?: string }) {
  return (
    <section className={`plank p-4 pt-5 ${className}`} role="dialog" aria-label={title}>
      <header className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-xl font-bold text-ink">{title}</h2>
        {onClose && (
          <button onClick={onClose} className="board board-cloth !min-h-9 !px-3" aria-label={`Close ${title}`}>
            Esc
          </button>
        )}
      </header>
      {children}
    </section>
  );
}

/** RLO amount with the coin glyph, always labeled devnet nearby (DESIGN.md). */
export function Rlo({ amount, className = "" }: { amount: number | string; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1 tabular-nums ${className}`}>
      <Sprite name="coin" size={14} />
      {amount} RLO
    </span>
  );
}
