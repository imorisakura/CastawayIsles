"use client";

import { useState } from "react";
import { DIFFICULTY, ITEMS, SHOP } from "@/game/data";
import { useGame } from "@/game/store";
import { explorerAddress, explorerTx, shortAddress } from "@/lib/solana/config";
import { useRlo } from "@/lib/useRlo";
import { useWallet } from "@/lib/wallet/context";
import { FaucetCard } from "../FaucetCard";
import { Plank, Rlo, Sprite } from "../ui";

/** Marlo's floating market. Prices are in RLO, a Solana devnet test token with no value. */
export function ShopPanel() {
  const wallet = useWallet();
  const { info, busy, buy } = useRlo();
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
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-sm text-ink">
        <span>
          {DIFFICULTY} difficulty prices. Stock is per wallet; daily stock returns at 00:00 UTC.
        </span>
        {wallet.address && (
          <span className="flex items-center gap-3 font-bold">
            <a className="font-normal underline underline-offset-2" href={explorerAddress(wallet.address)} target="_blank" rel="noopener noreferrer">
              {shortAddress(wallet.address)}
            </a>
            <Rlo amount={info?.balance ?? "…"} />
          </span>
        )}
      </div>
      <FaucetCard />
      {info && !info.configured && <p className="cloth mb-3 p-2 text-sm text-coral">The RLO token is not deployed on this server yet, so Marlo cannot trade.</p>}
      <ul className="grid max-h-[46vh] gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
        {SHOP.map((s) => {
          const left = info?.stock?.[s.id] ?? null;
          const out = left === 0;
          return (
          <li key={s.id} className={`cloth flex items-center gap-2 p-2 ${out ? "opacity-60" : ""}`}>
            <Sprite name={`item_${s.item}`} size={32} />
            <div className="min-w-0 flex-1">
              <p className="font-bold leading-tight">{s.label}</p>
              <p className="text-xs leading-snug">{s.desc}</p>
              <p className="text-xs leading-snug tabular-nums opacity-80">
                {out
                  ? s.limit.per === "day" ? "Sold out for you today" : "Already bought"
                  : `${left ?? s.limit.n} of ${s.limit.n} left ${s.limit.per === "day" ? "today" : "per wallet"}`}
              </p>
            </div>
            <button
              className="board board-sun !min-h-9 shrink-0 text-sm"
              disabled={!wallet.address || !!busy || !info?.configured || out || (info.balance ?? 0) < s.price}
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
          );
        })}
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
