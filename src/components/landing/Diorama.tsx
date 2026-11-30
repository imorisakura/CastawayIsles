"use client";

import { useEffect, useRef } from "react";
import { getArt, loadIsland, prepareArt } from "@/game/art";
import { SHADOW_GAP } from "@/game/gfx/sprites";
import { WATER_FRAMES } from "@/game/gfx/terrain";
import { TILE, getIsland } from "@/game/world";

/**
 * A live window onto Wreck Cay: the same ground, surf and sprites the game uses, with a camera
 * drifting along the beach. One still frame with reduced motion.
 */
export function Diorama({ className = "" }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let raf = 0;
    let alive = true;
    let onResize: (() => void) | null = null;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    (async () => {
      await prepareArt(undefined, 0);
      if (!alive || !ref.current) return;
      const canvas = ref.current;
      const g = canvas.getContext("2d")!;
      const art = await loadIsland(0);
      if (!alive) return;
      const isl = getIsland(0);
      const d = isl.dockEnd;
      const variant = (id: string, n: number) => {
        let h = 0;
        for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
        return Math.abs(h) % n;
      };
      const props = isl.nodes
        .filter((n) => n.kind !== "beacon")
        .map((n) => ({ n, v: variant(n.id, 3), x: n.x * TILE + 8, y: n.y * TILE + 15 }))
        .sort((a, b) => a.y - b.y);
      const crabs = isl.beach.slice(0, 40).filter((_, i) => i % 9 === 0).slice(0, 3).map((b, i) => ({ x: b.x * TILE + 8, y: b.y * TILE + 10, ph: i * 2.1 }));
      const W = art.width;
      const H = art.height;

      let vw = 0;
      let vh = 0;
      const resize = () => {
        const scale = window.innerWidth < 700 ? 2 : window.innerWidth > 1900 ? 4 : 3;
        vw = Math.ceil(canvas.clientWidth / scale);
        vh = Math.ceil(canvas.clientHeight / scale);
        canvas.width = vw;
        canvas.height = vh;
        g.imageSmoothingEnabled = false;
      };
      resize();
      onResize = resize;
      window.addEventListener("resize", resize);

      const img = (key: string, x: number, y: number, alpha = 1, flip = false) => {
        const c = getArt(key);
        if (!c) return;
        g.globalAlpha = alpha;
        if (flip) {
          g.save();
          g.translate(Math.round(x + c.width / 2), Math.round(y - c.height));
          g.scale(-1, 1);
          g.drawImage(c, 0, 0);
          g.restore();
        } else g.drawImage(c, Math.round(x - c.width / 2), Math.round(y - c.height));
        g.globalAlpha = 1;
      };

      const draw = (ms: number) => {
        const t = reduced ? 0 : ms / 1000;
        // Camera drifts along the southern beach around the dock.
        // Frame the hut and the landing beach, a little right of centre (the hero text sits left).
        const fx = (isl.hut.x * TILE + isl.spawn.x * TILE) / 2;
        const fy = (isl.hut.y * TILE + isl.spawn.y * TILE) / 2;
        const cx = Math.max(0, Math.min(W - vw, fx - vw * (vw > 300 ? 0.62 : 0.5) + Math.sin(t * 0.045) * 60));
        const cy = Math.max(0, Math.min(H - vh, fy - vh * 0.5 + Math.sin(t * 0.07) * 8));
        g.save();
        g.translate(-Math.round(cx), -Math.round(cy));
        g.drawImage(art.ground, 0, 0);
        g.drawImage(art.frames[Math.floor(t / 0.15) % WATER_FRAMES], 0, 0);
        // Cast shadows, then everything sorted by depth.
        const shadowOf = (key: string, x: number, y: number) => {
          const sh = getArt(`${key}_sh`);
          const c = getArt(key);
          if (!sh || !c) return;
          g.globalAlpha = 0.24;
          g.drawImage(sh, Math.round(x - c.width / 2), Math.round(y - (SHADOW_GAP[key] ?? 0) - 1));
          g.globalAlpha = 1;
        };
        const keyOf = (p: (typeof props)[number]) =>
          p.n.kind === "palm"
            ? `palm_${p.v}_${Math.floor(t / 0.42 + p.x) % 3}`
            : p.n.kind === "bush"
              ? `bush_${p.v}`
              : p.n.kind === "rock"
                ? `rock_${p.v}`
                : p.n.kind === "driftwood"
                  ? `driftwood_${p.v % 2}`
                  : p.n.kind === "spring"
                    ? `spring_${Math.floor(t / 0.5) % 2}`
                    : p.n.kind;
        const hx = isl.hut.x * TILE + 8;
        const hy = isl.hut.y * TILE + 16;
        const dusk = Math.sin(t * 0.02) > 0.6;
        for (const p of props) shadowOf(keyOf(p), p.x, p.y);
        shadowOf("hut", hx, hy);
        img("sailboat", d.x * TILE + 2 - 18, d.y * TILE + 22 + Math.sin(t * 2) * 0.8);
        img(`trader_${Math.floor(t / 0.7) % 2}`, d.x * TILE + 40, d.y * TILE + 26 + Math.sin(t * 1.6 + 1) * 0.8);
        const actors = [
          ...props.map((p) => ({
            y: p.y,
            draw: () => {
              img(keyOf(p), p.x, p.y);
            },
          })),
          { y: hy, draw: () => img(dusk ? "hut_lit" : "hut", hx, hy) },
          ...isl.decor.map((d) => {
            const v = Math.abs(Math.floor(Math.sin(d.x * 12.9898 + d.y * 78.233) * 43758) % 3);
            const key = d.kind === "fern" ? `fern_${v}` : d.kind === "pebbles" ? `pebbles_${v}` : `${d.kind}_${v}_${Math.floor(t / 0.65 + (d.x % 7) / 3) % 2}`;
            return { y: d.y - 2, draw: () => img(key, d.x, d.y) };
          }),
          ...crabs.map((c) => {
            const x = c.x + Math.sin(t * 0.6 + c.ph) * 14;
            return { y: c.y, draw: () => (img("shadow_12", x + 1, c.y + 2, 0.25), img(`crab_${Math.floor(t * 6) % 2}`, x, c.y)) };
          }),
          {
            y: isl.spawn.y * TILE + 14,
            draw: () => {
              const px = isl.spawn.x * TILE + 8;
              const py = isl.spawn.y * TILE + 14;
              img("shadow_12", px + 1, py + 2, 0.28);
              img("player_down_0", px, py);
            },
          },
        ].sort((a, b) => a.y - b.y);
        for (const a of actors) a.draw();
        // Gulls with their shadows on the water.
        for (let i = 0; i < 2; i++) {
          const gx = ((t * (22 + i * 8) + i * 260) % (vw + 120)) + cx - 60;
          const gy = cy + vh * (0.18 + i * 0.12) + Math.sin(t * 2 + i) * 3;
          img("shadow_8", gx + 6, gy + 40, 0.18);
          img(`gull_${Math.floor(t * 5 + i) % 2}`, gx, gy, 1, i === 1);
        }
        g.restore();
        if (!reduced && alive) raf = requestAnimationFrame(draw);
      };
      raf = requestAnimationFrame(draw);
    })();
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      if (onResize) window.removeEventListener("resize", onResize);
    };
  }, []);

  return <canvas ref={ref} aria-hidden="true" className={`block h-full w-full bg-abyss ${className}`} style={{ imageRendering: "pixelated" }} />;
}
