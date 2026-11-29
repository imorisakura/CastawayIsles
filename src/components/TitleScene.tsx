"use client";

import { useEffect, useRef } from "react";
import { PALETTE, getArt } from "@/game/art";

/**
 * The welcome scene: a sunset over the sea, Wreck Cay with its palms, a raft riding the swell and
 * gulls overhead. Drawn at 1/4 resolution and scaled up, using only the island palette.
 * With reduced motion it paints one still frame.
 */
export function TitleScene({ artReady }: { artReady: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current!;
    const g = canvas.getContext("2d")!;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    let W = 0;
    let H = 0;

    const resize = () => {
      const scale = window.innerWidth < 700 ? 3 : 4;
      W = Math.ceil(window.innerWidth / scale);
      H = Math.ceil(window.innerHeight / scale);
      canvas.width = W;
      canvas.height = H;
      g.imageSmoothingEnabled = false;
    };
    resize();

    const rect = (x: number, y: number, w: number, h: number, c: string) => {
      g.fillStyle = c;
      g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
    };
    const sprite = (key: string, x: number, y: number, s = 1, flip = false) => {
      const img = getArt(key);
      if (!img) return;
      g.save();
      if (flip) {
        g.translate(Math.round(x) + img.width * s, Math.round(y));
        g.scale(-1, 1);
        g.drawImage(img, 0, 0, img.width * s, img.height * s);
      } else g.drawImage(img, Math.round(x), Math.round(y), img.width * s, img.height * s);
      g.restore();
    };

    const draw = (ms: number) => {
      const t = ms / 1000;
      const horizon = Math.round(H * 0.58);

      // Sky in stepped bands, darkest at the top.
      const bands = [PALETTE.N, PALETTE.D, "#1f4f7a", PALETTE.S, PALETTE.P, PALETTE.O, PALETTE.Y];
      const bh = horizon / bands.length;
      bands.forEach((c, i) => rect(0, i * bh, W, bh + 1, c));

      // Setting sun, half below the horizon.
      const sunX = W * 0.68;
      const sunR = Math.max(14, Math.round(H * 0.11));
      for (let dy = -sunR; dy <= 0; dy++) {
        const half = Math.round(Math.sqrt(sunR * sunR - dy * dy));
        rect(sunX - half, horizon + dy, half * 2, 1, dy > -sunR * 0.35 ? PALETTE.O : "#f6b25f");
      }

      // Drifting clouds.
      for (let i = 0; i < 4; i++) {
        const cx = ((i * 97 + (reduced ? 0 : t * (3 + i))) % (W + 60)) - 30;
        const cy = 10 + i * (horizon * 0.14);
        rect(cx, cy, 26 + i * 4, 3, i % 2 ? PALETTE.C : PALETTE.F);
        rect(cx + 6, cy - 2, 12, 2, i % 2 ? PALETTE.C : PALETTE.F);
      }

      // Sea.
      rect(0, horizon, W, H - horizon, PALETTE.D);
      for (let y = horizon + 2; y < H; y += 3) {
        const depth = (y - horizon) / (H - horizon);
        for (let i = 0; i < 6; i++) {
          const len = 4 + depth * 14;
          const x = ((i * 71 + y * 13 + (reduced ? 0 : t * (8 + depth * 22))) % (W + 40)) - 20;
          rect(x, y, len, 1, depth > 0.5 ? PALETTE.S : "#1f4f7a");
        }
      }
      // Sun glitter on the water.
      for (let y = horizon + 1; y < H; y += 2) {
        const spread = 4 + (y - horizon) * 0.5;
        const on = reduced || Math.sin(t * 6 + y * 1.7) > -0.2;
        if (on) rect(sunX - spread / 2 + Math.sin(t * 2 + y) * 2, y, spread * (0.4 + ((y * 7) % 5) / 10), 1, y % 4 ? PALETTE.O : PALETTE.Y);
      }

      // Wreck Cay.
      const ix = W * (W < 200 ? 0.1 : 0.08);
      const iy = horizon + Math.round(H * 0.1);
      const iw = Math.max(70, W * 0.36);
      for (let r = 0; r < 10; r++) {
        const w = iw * (1 - (r / 10) ** 2);
        rect(ix + (iw - w) / 2, iy - r, w, 1, r < 2 ? PALETTE.y : PALETTE.Y);
      }
      rect(ix - 4, iy + 1, iw + 8, 1, PALETTE.F);
      if (artReady) {
        const sway = reduced ? 0 : Math.round(Math.sin(t * 1.6));
        sprite("palm", ix + iw * 0.18 + sway, iy - 40, 2);
        sprite("palm", ix + iw * 0.46 - sway, iy - 46, 2, true);
        sprite("palm", ix + iw * 0.7 + sway, iy - 36, 2);
        sprite("crate", ix + iw * 0.06, iy - 18, 1);
        // Raft riding the swell, and the trader further out.
        sprite("raft", W * 0.58 + (reduced ? 0 : Math.sin(t * 0.5) * 6), H * 0.8 + (reduced ? 0 : Math.sin(t * 2) * 1.5), 2);
        sprite("trader", W * 0.08, horizon + 4 + (reduced ? 0 : Math.sin(t * 1.4) * 1), 1);
        for (let i = 0; i < 3; i++) {
          const gx = ((i * 131 + (reduced ? 0 : t * (14 + i * 4))) % (W + 40)) - 20;
          const gy = H * 0.14 + i * 12 + (reduced ? 0 : Math.sin(t * 3 + i) * 3);
          sprite("gull", gx, gy, 1, i === 1);
        }
      }

      if (!reduced) raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    const onResize = () => {
      resize();
      if (reduced) requestAnimationFrame(draw);
    };
    window.addEventListener("resize", onResize);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
    };
  }, [artReady]);

  return <canvas ref={ref} aria-hidden="true" className="fixed inset-0 h-full w-full" style={{ imageRendering: "pixelated" }} />;
}
