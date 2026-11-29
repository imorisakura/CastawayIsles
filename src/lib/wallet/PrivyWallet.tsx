"use client";

import { PrivyProvider, usePrivy } from "@privy-io/react-auth";
import { toSolanaWalletConnectors, useSignTransaction, useWallets } from "@privy-io/react-auth/solana";
import { useMemo, type ReactNode } from "react";
import { WalletContext, type GameWallet } from "./context";

const connectors = toSolanaWalletConnectors();

/**
 * Privy: sign in with Google (an embedded Solana wallet is created after the first login)
 * or with an external Solana wallet such as Phantom, Solflare or Backpack. Devnet only.
 */
export function PrivyWallet({ appId, children }: { appId: string; children: ReactNode }) {
  return (
    <PrivyProvider
      appId={appId}
      config={{
        loginMethods: ["google", "wallet"],
        appearance: { theme: "dark", accentColor: "#F08A3C", walletChainType: "solana-only", landingHeader: "Sign in to Castaway Isles" },
        embeddedWallets: { solana: { createOnLogin: "users-without-wallets" }, ethereum: { createOnLogin: "off" } },
        externalWallets: { solana: { connectors, chain: "solana:devnet" } },
      }}
    >
      <Bridge>{children}</Bridge>
    </PrivyProvider>
  );
}

function Bridge({ children }: { children: ReactNode }) {
  const { ready, authenticated, user, login, logout } = usePrivy();
  const { wallets } = useWallets();
  const { signTransaction } = useSignTransaction();

  const api = useMemo<GameWallet>(() => {
    // Prefer the wallet the player signed in with; the embedded one comes from Google sign-in.
    const wallet = wallets[0];
    const external = wallet && !("walletClientType" in wallet && (wallet as { walletClientType?: string }).walletClientType === "privy");
    return {
      mode: "privy",
      ready,
      address: authenticated && wallet ? wallet.address : null,
      label: wallet ? (external ? `${(wallet as { standardWallet?: { name?: string } }).standardWallet?.name ?? "Solana"} wallet` : "Google wallet (Privy)") : "Wallet",
      userName: user?.google?.name ?? user?.google?.email ?? null,
      login: () => login(),
      logout: () => logout(),
      signTransaction: async (bytes) => {
        if (!wallet) throw new Error("No Solana wallet connected");
        const out = await signTransaction({ transaction: bytes, wallet, chain: "solana:devnet" });
        return out.signedTransaction;
      },
    };
  }, [ready, authenticated, user, wallets, login, logout, signTransaction]);

  return <WalletContext.Provider value={api}>{children}</WalletContext.Provider>;
}
