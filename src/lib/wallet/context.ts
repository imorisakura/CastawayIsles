"use client";

import { createContext, useContext } from "react";

export interface GameWallet {
  /** "privy" = Google or an external Solana wallet through Privy. "burner" = labeled devnet test wallet kept in this browser. */
  mode: "privy" | "burner";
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
