"use client";

import { createContext, useContext } from "react";

export interface GameWallet {
  /** "privy" = Google or an external Solana wallet through Privy. "solana" = Wallet Standard wallets (Phantom, Solflare, Backpack) or the labeled devnet test wallet. */
  mode: "privy" | "solana";
  ready: boolean;
  address: string | null;
  /** What the player sees: "Google wallet", "Phantom", "Devnet test wallet". */
  label: string;
  userName: string | null;
  login: () => void;
  logout: () => Promise<void>;
  /** Signs serialized transaction bytes and returns the signed bytes. */
  signTransaction: (tx: Uint8Array) => Promise<Uint8Array>;
}

export const WalletContext = createContext<GameWallet | null>(null);

export function useWallet() {
  const w = useContext(WalletContext);
  if (!w) throw new Error("useWallet must be used inside <WalletProvider>");
  return w;
}
