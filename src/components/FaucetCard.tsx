"use client";

import { useState } from "react";
import { FAUCET_RLO, FAUCET_SOL } from "@/game/data";
import { explorerTx } from "@/lib/solana/config";
import { useRlo } from "@/lib/useRlo";
import { useWallet } from "@/lib/wallet/context";
import { Rlo, Sprite } from "./ui";

/** Starter faucet: once per wallet, 0.1 devnet SOL and 10 RLO from the game pool. */
export function FaucetCard({ hideWhenClaimed = false }: { hideWhenClaimed?: boolean }) {
  const wallet = useWallet();
  const { info, busy, claim } = useRlo();
  const [note, setNote] = useState<{ text: string; sig?: string; bad?: boolean } | null>(null);
  const claimed = info?.faucet ?? null;
  if (hideWhenClaimed && claimed && !note) return null;

  return (
    <div className="cloth mb-3 p-2 text-sm">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <Sprite name="coin" size={24} />
        <div className="min-w-0 flex-1">
          <p className="font-bold leading-tight">Starter faucet</p>
          <p className="text-xs leading-snug">
            {FAUCET_SOL} devnet SOL and {FAUCET_RLO} RLO, once per wallet. Devnet test tokens, no value.
          </p>
        </div>
        {!wallet.address ? (
          <button className="board board-sea !min-h-9 text-xs" onClick={wallet.login}>
            Sign in to claim
          </button>
        ) : claimed ? (
          <a className="text-xs underline underline-offset-2" href={explorerTx(claimed)} target="_blank" rel="noopener noreferrer">
            Claimed
          </a>
        ) : (
          <button
            className="board board-sun !min-h-9 text-sm"
            disabled={!!busy || !info?.configured}
            onClick={async () => {
              setNote(null);
              try {
                const r = await claim();
                setNote({ text: `Sent ${r.sol} devnet SOL and ${r.rlo} RLO to your wallet.`, sig: r.signature });
              } catch (e) {
                setNote({ text: (e as Error).message, bad: true });
              }
            }}
          >
            {busy === "faucet" ? "Sending…" : (
              <span className="inline-flex items-center gap-2">
                Claim {FAUCET_SOL} SOL + <Rlo amount={FAUCET_RLO} />
              </span>
            )}
          </button>
        )}
      </div>
      {info && !info.configured && <p className="mt-2 text-xs text-coral">Opens once RLO is deployed on this server.</p>}
      {note && (
        <p className={`mt-2 text-xs ${note.bad ? "text-coral" : ""}`} role="status">
          {note.text}{" "}
          {note.sig && (
            <a className="underline underline-offset-2" href={explorerTx(note.sig)} target="_blank" rel="noopener noreferrer">
              View on Solana Explorer (devnet)
            </a>
          )}
        </p>
      )}
    </div>
  );
}
