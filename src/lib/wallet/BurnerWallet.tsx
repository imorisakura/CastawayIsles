"use client";

import { Keypair, VersionedTransaction } from "@solana/web3.js";
import bs58 from "bs58";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { WalletContext, type GameWallet } from "./context";

const KEY = "castaway-devnet-wallet";

/**
 * Devnet test wallet for when no Privy app ID is configured. The key lives in this browser's
 * localStorage, is labeled as such everywhere, and must never hold anything of value.
 */
export function BurnerWallet({ children }: { children: ReactNode }) {
  const [kp, setKp] = useState<Keypair | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) setKp(Keypair.fromSecretKey(bs58.decode(raw)));
    } catch {}
    setReady(true);
  }, []);

  const login = useCallback(() => {
    const k = Keypair.generate();
    try {
      localStorage.setItem(KEY, bs58.encode(k.secretKey));
    } catch {}
    setKp(k);
  }, []);

  const api = useMemo<GameWallet>(
    () => ({
      mode: "burner",
      ready,
      address: kp?.publicKey.toBase58() ?? null,
      label: "Devnet test wallet (this browser)",
      userName: kp ? "Castaway" : null,
      login,
      logout: async () => {
        try {
          localStorage.removeItem(KEY);
        } catch {}
        setKp(null);
      },
      signTransaction: async (bytes) => {
        if (!kp) throw new Error("No wallet");
        const tx = VersionedTransaction.deserialize(bytes);
        tx.sign([kp]);
        return tx.serialize();
      },
    }),
    [ready, kp, login],
  );

  return <WalletContext.Provider value={api}>{children}</WalletContext.Provider>;
}
