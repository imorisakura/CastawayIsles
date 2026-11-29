"use client";

import { shortAddress } from "@/lib/solana/config";
import { useGame } from "@/game/store";
import { useRlo } from "@/lib/useRlo";
import { useWallet } from "@/lib/wallet/context";
import { Rlo } from "./ui";

export function WalletChip() {
  const wallet = useWallet();
  const { info } = useRlo();
  if (!wallet.address) {
    return (
      <button className="board board-sea pointer-events-auto text-xs" onClick={wallet.login}>
        Sign in for the RLO shop
      </button>
    );
  }
  return (
    <div className="cloth pointer-events-auto px-2 py-1 text-xs shadow-[3px_3px_0_var(--color-ink)]" title={wallet.address}>
      <p className="font-semibold">{wallet.label}</p>
      <p className="flex items-center justify-between gap-3">
        <span className="tabular-nums">{shortAddress(wallet.address)}</span>
        <Rlo amount={info?.balance ?? "…"} />
      </p>
      <p className="text-[10px] opacity-70">Solana devnet, test token</p>
      {info?.configured && !info.faucet && (
        <button className="board board-sun mt-1 !min-h-7 w-full justify-center text-xs" onClick={() => useGame.getState().setPanel("tasks")}>
          Starter faucet ready
        </button>
      )}
    </div>
  );
}
