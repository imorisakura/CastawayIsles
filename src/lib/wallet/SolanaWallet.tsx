"use client";

import { WalletReadyState, type WalletName } from "@solana/wallet-adapter-base";
import { ConnectionProvider, WalletProvider as AdapterProvider, useWallet as useAdapter } from "@solana/wallet-adapter-react";
import { Keypair, VersionedTransaction } from "@solana/web3.js";
import bs58 from "bs58";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { SOLANA_RPC_URL } from "@/lib/solana/config";
import { WalletContext, type GameWallet } from "./context";
import { WalletPicker } from "./WalletPicker";

const BURNER_KEY = "castaway-devnet-wallet";

/**
 * Solana wallets through Wallet Standard: every installed wallet (Phantom, Solflare, Backpack and
 * others) is detected and listed in a picker. A labeled devnet test wallet kept in this browser
 * is offered as a no-install fallback. Transactions are only signed here; the server sends them
 * to devnet.
 */
export function SolanaWallet({ children }: { children: ReactNode }) {
  return (
    <ConnectionProvider endpoint={SOLANA_RPC_URL}>
      <AdapterProvider wallets={[]} autoConnect localStorageKey="castaway-wallet-name">
        <Bridge>{children}</Bridge>
      </AdapterProvider>
    </ConnectionProvider>
  );
}

function Bridge({ children }: { children: ReactNode }) {
  const ad = useAdapter();
  const [burner, setBurner] = useState<Keypair | null>(null);
  const [mounted, setMounted] = useState(false);
  const [picker, setPicker] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(BURNER_KEY);
      if (raw) setBurner(Keypair.fromSecretKey(bs58.decode(raw)));
    } catch {}
    setMounted(true);
  }, []);

  // After a wallet is chosen, connect to it.
  useEffect(() => {
    if (!pending || ad.wallet?.adapter.name !== pending || ad.connected || ad.connecting) return;
    ad.connect()
      .then(() => setPicker(false))
      .catch((e: Error) => setError(e.message || "The wallet did not connect."))
      .finally(() => setPending(null));
  }, [pending, ad]);

  useEffect(() => {
    if (ad.connected) setPicker(false);
  }, [ad.connected]);

  const choose = useCallback(
    (name: string) => {
      setError(null);
      setPending(name);
      if (ad.wallet?.adapter.name !== name) ad.select(name as WalletName);
    },
    [ad],
  );

  const useBurner = useCallback(() => {
    let k = burner;
    if (!k) {
      k = Keypair.generate();
      try {
        localStorage.setItem(BURNER_KEY, bs58.encode(k.secretKey));
      } catch {}
      setBurner(k);
    }
    setPicker(false);
  }, [burner]);

  const external = ad.connected && ad.publicKey ? ad : null;

  const api = useMemo<GameWallet>(
    () => ({
      mode: "solana",
      ready: mounted && !ad.connecting,
      address: external ? external.publicKey!.toBase58() : (burner?.publicKey.toBase58() ?? null),
      label: external ? `${external.wallet?.adapter.name ?? "Solana"} wallet` : "Devnet test wallet (this browser)",
      userName: null,
      login: () => {
        setError(null);
        setPicker(true);
      },
      logout: async () => {
        if (external) await ad.disconnect();
        else {
          try {
            localStorage.removeItem(BURNER_KEY);
          } catch {}
          setBurner(null);
        }
      },
      signTransaction: async (bytes) => {
        const tx = VersionedTransaction.deserialize(bytes);
        if (external) {
          if (!ad.signTransaction) throw new Error("This wallet cannot sign transactions.");
          try {
            const signed = await ad.signTransaction(tx);
            return signed.serialize();
          } catch (e) {
            const msg = (e as Error).message || "";
            throw new Error(/reject|cancel|denied/i.test(msg) ? "You declined the request in your wallet." : `${msg || "The wallet could not sign."} If it keeps failing, switch your wallet to Solana devnet.`);
          }
        }
        if (!burner) throw new Error("Connect a wallet first.");
        tx.sign([burner]);
        return tx.serialize();
      },
    }),
    [mounted, ad, external, burner],
  );

  const wallets = ad.wallets
    .filter((w) => w.readyState === WalletReadyState.Installed || w.readyState === WalletReadyState.Loadable)
    .map((w) => ({ name: w.adapter.name as string, icon: w.adapter.icon }));

  return (
    <WalletContext.Provider value={api}>
      {children}
      {picker && (
        <WalletPicker
          wallets={wallets}
          busy={pending}
          error={error}
          hasBurner={!!burner}
          onPick={choose}
          onBurner={useBurner}
          onClose={() => {
            setPicker(false);
            setPending(null);
          }}
        />
      )}
    </WalletContext.Provider>
  );
}
