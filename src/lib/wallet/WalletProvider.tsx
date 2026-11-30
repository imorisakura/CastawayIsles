"use client";

import type { ReactNode } from "react";
import { SolanaWallet } from "./SolanaWallet";
import { PrivyWallet } from "./PrivyWallet";

const APP_ID = process.env.NEXT_PUBLIC_PRIVY_APP_ID ?? "";

/** Privy when an app ID is set; otherwise Solana wallets via Wallet Standard, with a labeled devnet test wallet as fallback. */
export function WalletProvider({ children }: { children: ReactNode }) {
  return APP_ID ? <PrivyWallet appId={APP_ID}>{children}</PrivyWallet> : <SolanaWallet>{children}</SolanaWallet>;
}
