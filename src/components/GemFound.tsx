"use client";

import { useState } from "react";
import { GEM_REWARD, ISLANDS } from "@/game/data";
import { useHud } from "@/game/hud";
import { useGame } from "@/game/store";
import { explorerTx } from "@/lib/solana/config";
import { claimKey, useTasks } from "@/lib/useTasks";
import { useWallet } from "@/lib/wallet/context";
import { Rlo, Sprite } from "./ui";

/** Shown when a hidden gem is picked up: claim its devnet RLO from the pool right away. */
export function GemFound() {
  const id = useHud((s) => s.gemFound);
  const close = () => useHud.getState().setGemFound(null);
  const wallet = useWallet();
  const claims = useGame((s) => s.claims);
  const { claim, busy, meta } = useTasks();
  const [note, setNote] = useState<{ text: string; sig?: string; bad?: boolean } | null>(null);
  if (id === null) return null;
  const taskId = `g_${id}`;
  const sig = claims[claimKey(wallet.address, taskId, "once")];

  return (
    <div className="fixed inset-0 z-40 grid place-items-center bg-ink/55 p-3" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <section role="dialog" aria-modal="true" aria-label="Hidden gem found" className="plank w-[min(94vw,440px)] p-5 pt-6 text-center">
        <div className="cloth grid place-items-center py-4">
          <Sprite name="gem_0" size={84} />
        </div>
        <h2 className="mt-4 text-3xl text-cloth [text-shadow:3px_3px_0_var(--color-ink)]">Hidden gem found</h2>
        <p className="cloth mt-3 p-3">
          The gem of {ISLANDS[id].name} is worth <strong>{GEM_REWARD.toLocaleString("en-US")} RLO</strong>, a Solana devnet test token with no value. One claim per wallet.
        </p>
        <div className="mt-4 flex flex-col gap-2">
          {sig ? (
            <a className="board board-cloth" href={explorerTx(sig)} target="_blank" rel="noopener noreferrer">
              Claimed: view on Solana Explorer (devnet)
            </a>
          ) : !wallet.address ? (
            <button className="board board-sea text-lg" onClick={wallet.login}>
              Connect a wallet to claim
            </button>
          ) : (
            <button
              className="board board-flame text-lg"
              disabled={!!busy || meta?.configured === false}
              onClick={async () => {
                setNote(null);
                try {
                  const r = await claim(taskId);
                  setNote({ text: `${GEM_REWARD.toLocaleString("en-US")} devnet RLO sent to your wallet.`, sig: r.signature });
                } catch (e) {
                  setNote({ text: (e as Error).message, bad: true });
                }
              }}
            >
              {busy === taskId ? "Sending…" : (
                <span className="inline-flex items-center gap-2">
                  Claim <Rlo amount={GEM_REWARD.toLocaleString("en-US")} />
                </span>
              )}
            </button>
          )}
          <button className="board board-cloth" onClick={close}>
            {sig || note?.sig ? "Back to the island" : "Later (Tasks, Hidden gems)"}
          </button>
        </div>
        {note && (
          <p className={`cloth mt-3 p-2 text-sm ${note.bad ? "text-[#8a1f24]" : ""}`} role="status">
            {note.text}{" "}
            {note.sig && (
              <a className="underline underline-offset-2" href={explorerTx(note.sig)} target="_blank" rel="noopener noreferrer">
                View on Solana Explorer (devnet)
              </a>
            )}
          </p>
        )}
      </section>
    </div>
  );
}
