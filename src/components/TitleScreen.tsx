"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { prepareArt } from "@/game/art";
import { getIsland } from "@/game/world";
import { hasSave, useGame } from "@/game/store";
import { ISLANDS } from "@/game/data";
import { shortAddress } from "@/lib/solana/config";
import { useWallet } from "@/lib/wallet/context";
import { Diorama } from "./landing/Diorama";
import { AudioToggles } from "./AudioToggles";
import { SettingsButton } from "./SettingsPanel";
import { setMood } from "@/game/audio";
import { Sprite } from "./ui";

const STEPS = ["Unpacking the sea chart", "Launching the game engine", "Painting the islands", "Shaping the shorelines", "Checking your wallet"];

/**
 * Loading and welcome screen. The progress bar follows real work: the font, the Phaser download,
 * painting every sprite, generating the four islands and getting the wallet ready.
 */
export function TitleScreen({ onPhaser }: { onPhaser: (mod: typeof import("@/game/scenes")) => void }) {
  const screen = useGame((s) => s.screen);
  const setScreen = useGame((s) => s.setScreen);
  const newGame = useGame((s) => s.newGame);
  const wallet = useWallet();
  const [step, setStep] = useState(0);
  const [progress, setProgress] = useState(0);
  const [artReady, setArtReady] = useState(false);
  const [saved, setSaved] = useState(false);
  const loading = screen === "loading";

  useEffect(() => {
    let alive = true;
    (async () => {
      const at = (s: number, p: number) => alive && (setStep(s), setProgress(p));
      at(0, 0.02);
      await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 2000))]);
      at(1, 0.12);
      const mod = await import("@/game/scenes");
      onPhaser(mod);
      at(2, 0.35);
      await prepareArt((p) => at(2, 0.35 + p * 0.35), useGame.getState().island);
      if (alive) setArtReady(true);
      for (let i = 0; i < ISLANDS.length; i++) {
        getIsland(i);
        at(3, 0.7 + ((i + 1) / ISLANDS.length) * 0.2);
        await new Promise((r) => setTimeout(r, 0));
      }
      at(4, 0.92);
    })();
    return () => {
      alive = false;
    };
  }, [onPhaser]);

  useEffect(() => {
    if (screen === "title" || screen === "loading") setMood("title");
  }, [screen]);

  // The last step waits for the wallet provider, then the title appears.
  useEffect(() => {
    if (step === 4 && wallet.ready && loading) {
      setProgress(1);
      setSaved(hasSave());
      const t = setTimeout(() => setScreen("title"), 350);
      return () => clearTimeout(t);
    }
  }, [step, wallet.ready, loading, setScreen]);

  if (screen !== "loading" && screen !== "title") return null;

  return (
    <div className="fixed inset-0 z-20 overflow-y-auto">
      {artReady ? <Diorama className="fixed inset-0" /> : <div className="fixed inset-0 bg-abyss" />}
      <div className="relative flex min-h-full flex-col items-center justify-between px-4 py-8 sm:py-12">
        <Link href="/" className="board board-cloth !min-h-9 absolute top-3 left-3 text-sm">
          Harbour
        </Link>
        <div className="text-center">
          <h1 className="text-5xl font-bold tracking-tight text-cloth [text-shadow:4px_4px_0_var(--color-ink)] sm:text-7xl">Castaway Isles</h1>
          <p className="mt-3 inline-block bg-ink/80 px-3 py-1 text-lg text-sand-light">Survive four islands. Build a boat. Sail home.</p>
        </div>

        <div className="flex w-full flex-col items-center gap-6 sm:items-end sm:pr-[4vw]">
        {loading ? (
          <div className="plank w-full max-w-md p-4 pt-5" aria-live="polite">
            <p className="text-sm font-semibold">{STEPS[step]}…</p>
            {/* Rope line with a raft that sails along it as the game loads. */}
            <div className="relative mt-3 h-8" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}>
              <div className="absolute inset-x-0 top-1/2 h-[6px] -translate-y-1/2 border-2 border-bark bg-[repeating-linear-gradient(90deg,var(--color-rope)_0_4px,var(--color-bark)_4px_6px)]" />
              <div className="absolute top-1/2 h-[6px] -translate-y-1/2 bg-sunset" style={{ width: `${progress * 100}%` }} />
              <div className="absolute -top-1 transition-[left] duration-200" style={{ left: `calc(${progress * 100}% - 24px)` }}>
                {artReady ? <Sprite name="raft" size={48} /> : null}
              </div>
            </div>
            <p className="mt-2 text-right text-sm tabular-nums">{Math.round(progress * 100)}%</p>
          </div>
        ) : (
          <div className="plank w-full max-w-md p-5 pt-6">
            <div className="flex flex-col gap-3">
              {saved && (
                <button className="board board-sun text-lg" onClick={() => setScreen("play")} autoFocus>
                  Continue (day {useGame.getState().day} on {ISLANDS[useGame.getState().island].name})
                </button>
              )}
              <button className={`board ${saved ? "board-cloth" : "board-sun"} text-lg`} onClick={newGame} autoFocus={!saved}>
                {saved ? "New game" : "Start surviving"}
              </button>
            </div>
            <div className="cloth mt-4 p-3 text-sm">
              {wallet.address ? (
                <div className="flex items-center justify-between gap-2">
                  <span>
                    {wallet.label}: <span className="tabular-nums">{shortAddress(wallet.address)}</span>
                  </span>
                  <button className="underline underline-offset-2" onClick={() => wallet.logout()}>
                    Sign out
                  </button>
                </div>
              ) : (
                <div className="flex flex-col gap-2">
                  <p>Sign in to trade with Marlo for RLO, a Solana devnet test token with no value. Playing needs no sign-in.</p>
                  <button className="board board-sea" onClick={wallet.login}>
                    {wallet.mode === "privy" ? "Sign in with Google or a Solana wallet" : "Connect a Solana wallet"}
                  </button>
                </div>
              )}
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <AudioToggles />
              <SettingsButton />
            </div>
            <p className="mt-3 text-xs pointer-coarse:hidden">WASD or arrows to move, E to act, F to build a campfire, I pack, C craft, M chart.</p>
            <p className="mt-3 hidden text-xs pointer-coarse:block">Drag the stick to move, tap Act to gather and Fire to build a campfire.</p>
          </div>
        )}
        <p className="self-center text-xs text-foam [text-shadow:1px_1px_0_var(--color-ink)]">RLO lives on Solana devnet only. It is a test token and has no monetary value.</p>
        </div>
      </div>
    </div>
  );
}
