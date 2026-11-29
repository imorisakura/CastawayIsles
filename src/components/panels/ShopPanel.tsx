"use client";

import { useState } from "react";
import { FAUCET_AMOUNT, ITEMS, SHOP } from "@/game/data";
import { useGame } from "@/game/store";
import { explorerAddress, explorerTx, shortAddress } from "@/lib/solana/config";
import { useRlo } from "@/lib/useRlo";
import { useWallet } from "@/lib/wallet/context";
import { Plank, Rlo, Sprite } from "../ui";

/** Marlo's floating market. Prices are in RLO, a Solana devnet test token with no value. */
export function ShopPanel() {
  const wallet = useWallet();
  const { info, busy, claim, buy } = useRlo();
  const grant = useGame((s) => s.grant);
  const [note, setNote] = useState<{ text: string; sig?: string; bad?: boolean } | null>(null);
  const close = () => useGame.getState().setPanel(null);

  const run = async (fn: () => Promise<void>) => {
    setNote(null);
    try {
      await fn();
    } catch (e) {
      setNote({ text: (e as Error).message, bad: true });
    }
  };

  return (
    <Plank title="Marlo's floating market" onClose={close} className="w-[min(94vw,640px)]">
      <div className="cloth mb-3 flex flex-wrap items-center justify-between gap-2 p-2 text-sm">
        {wallet.address ? (
          <>
            <span>
              {wallet.label}{" "}
              <a className="underline underline-offset-2" href={explorerAddress(wallet.address)} target="_blank" rel="noopener noreferrer">
                {shortAddress(wallet.address)}
              </a>
            </span>
            <span className="font-bold">
              <Rlo amount={info?.balance ?? "…"} />
            </span>
            <button className="board board-sea !min-h-8 text-xs" disabled={!!busy || !info?.configured} onClick={() => run(async () => {
              const r = await claim();
              setNote({ text: `Faucet sent ${r.amount} devnet RLO.`, sig: r.signature });
            })}>
              {busy === "faucet" ? "Claiming…" : `Claim ${FAUCET_AMOUNT} devnet RLO`}
            </button>
          </>
        ) : (
          <>
            <span>Sign in to trade. RLO is a Solana devnet test token with no value.</span>
            <button className="board board-sea !min-h-8 text-xs" onClick={wallet.login}>
              Sign in
            </button>
          </>
        )}
      </div>
      {info && !info.configured && <p className="cloth mb-3 p-2 text-sm text-coral">The RLO token is not deployed on this server yet, so Marlo cannot trade.</p>}
      <ul className="grid max-h-[46vh] gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
        {SHOP.map((s) => (
          <li key={s.id} className="cloth flex items-center gap-2 p-2">
            <Sprite name={`item_${s.item}`} size={32} />
            <div className="min-w-0 flex-1">
              <p className="font-bold leading-tight">{s.label}</p>
              <p className="text-xs leading-snug">{s.desc}</p>
            </div>
            <button
              className="board board-sun !min-h-9 shrink-0 text-sm"
              disabled={!wallet.address || !!busy || !info?.configured || (info.balance ?? 0) < s.price}
              onClick={() =>
                run(async () => {
                  const r = await buy(s.id);
                  grant(s.item, s.qty, `Marlo hands you ${s.qty} ${ITEMS[s.item].name.toLowerCase()}.`);
                  useGame.getState().track({ purchases: 1 });
                  setNote({ text: `Bought ${s.label} for ${s.price} devnet RLO.`, sig: r.signature });
                })
              }
            >
              {busy === s.id ? "Signing…" : <Rlo amount={s.price} />}
            </button>
          </li>
        ))}
      </ul>
      {note && (
        <p className={`cloth mt-3 p-2 text-sm ${note.bad ? "text-coral" : ""}`} role="status">
          {note.text}{" "}
          {note.sig && (
            <a className="underline underline-offset-2" href={explorerTx(note.sig)} target="_blank" rel="noopener noreferrer">
              View on Solana Explorer (devnet)
            </a>
          )}
        </p>
      )}
    </Plank>
  );
}
