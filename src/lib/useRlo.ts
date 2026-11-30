"use client";

import { useCallback, useEffect, useState } from "react";
import { useWallet } from "@/lib/wallet/context";
import { sfx } from "@/game/audio";

export interface RloInfo {
  configured: boolean;
  mint: string | null;
  treasury: string | null;
  balance: number | null;
  /** The wallet's devnet SOL. */
  sol: number | null;
  /** Signature of this wallet's starter faucet claim, or null if it has not claimed. */
  faucet: string | null;
  /** Purchases left per shop item for this wallet. */
  stock: Record<string, number> | null;
}

const b64 = {
  toBytes: (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)),
  fromBytes: (u: Uint8Array) => btoa(String.fromCharCode(...u)),
};

/** Fired after anything changes a balance, so every balance on screen refreshes together. */
export const announceRlo = () => window.dispatchEvent(new Event("castaway:rlo"));

/** Balances, the once-per-wallet starter faucet and purchases for RLO (Solana devnet test token, no value). */
export function useRlo() {
  const wallet = useWallet();
  const [info, setInfo] = useState<RloInfo | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const q = wallet.address ? `?owner=${wallet.address}` : "";
    try {
      const r = await fetch(`/api/rlo${q}`, { cache: "no-store" });
      setInfo(await r.json());
    } catch {
      setInfo((i) => i);
    }
  }, [wallet.address]);

  useEffect(() => {
    void refresh();
    const on = () => void refresh();
    window.addEventListener("castaway:rlo", on);
    return () => window.removeEventListener("castaway:rlo", on);
  }, [refresh]);

  const claim = useCallback(async () => {
    if (!wallet.address) throw new Error("Sign in first.");
    setBusy("faucet");
    try {
      const r = await fetch("/api/faucet", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ owner: wallet.address }) });
      const d = await r.json();
      announceRlo();
      if (!r.ok) throw new Error(d.error ?? "Faucet failed");
      sfx("coin");
      return d as { signature: string; sol: number; rlo: number };
    } finally {
      setBusy(null);
    }
  }, [wallet.address, refresh]);

  const buy = useCallback(
    async (shopId: string) => {
      if (!wallet.address) throw new Error("Sign in first.");
      setBusy(shopId);
      try {
        const r = await fetch("/api/shop/order", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ owner: wallet.address, shopId }) });
        const order = await r.json();
        if (!r.ok) throw new Error(order.error ?? "Could not create the order");
        const signed = await wallet.signTransaction(b64.toBytes(order.tx));
        const s = await fetch("/api/shop/submit", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ tx: b64.fromBytes(signed), order: order.order }) });
        const done = await s.json();
        if (!s.ok) throw new Error(done.error ?? "Purchase failed");
        announceRlo();
        sfx("coin");
        return done as { signature: string; item: string; qty: number };
      } finally {
        setBusy(null);
      }
    },
    [wallet, refresh],
  );

  return { info, busy, refresh, claim, buy };
}
