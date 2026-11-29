"use client";

import type { ReactNode } from "react";
import { BurnerWallet } from "./BurnerWallet";
import { PrivyWallet } from "./PrivyWallet";

const APP_ID = process.env.NEXT_PUBLIC_PRIVY_APP_ID ?? "";

/** Privy when an app ID is set; otherwise a clearly-labeled devnet test wallet so the game stays playable. */
export function WalletProvider({ children }: { children: ReactNode }) {
  return APP_ID ? <PrivyWallet appId={APP_ID}>{children}</PrivyWallet> : <BurnerWallet>{children}</BurnerWallet>;
}
