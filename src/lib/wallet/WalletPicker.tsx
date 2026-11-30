"use client";

import { useEffect, useState } from "react";

const INSTALL = [
  { name: "Phantom", url: "https://phantom.com/download" },
  { name: "Solflare", url: "https://solflare.com/download" },
  { name: "Backpack", url: "https://backpack.app/download" },
];

/** Picks a Solana wallet: detected wallets first, install links or mobile deep links otherwise. */
export function WalletPicker({
  wallets,
  busy,
  error,
  hasBurner,
  onPick,
  onBurner,
  onClose,
}: {
  wallets: { name: string; icon: string }[];
  busy: string | null;
  error: string | null;
  hasBurner: boolean;
  onPick: (name: string) => void;
  onBurner: () => void;
  onClose: () => void;
}) {
  const [here, setHere] = useState({ href: "", origin: "", mobile: false });
  useEffect(() => {
    setHere({ href: window.location.href, origin: window.location.origin, mobile: /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) });
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const enc = encodeURIComponent;

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-ink/60 p-3" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <section role="dialog" aria-modal="true" aria-label="Connect a Solana wallet" className="plank w-[min(94vw,460px)] p-4 pt-5">
        <header className="mb-3 flex items-center justify-between gap-3">
          <h2 className="font-pixel text-2xl text-cloth [text-shadow:2px_2px_0_var(--color-ink)]">Connect a wallet</h2>
          <button className="board board-cloth !min-h-9 !px-3" onClick={onClose} aria-label="Close">
            Esc
          </button>
        </header>

        <div className="cloth p-3">
          {wallets.length > 0 ? (
            <>
              <p className="mb-2 text-sm font-semibold">Solana wallets in this browser</p>
              <ul className="space-y-2">
                {wallets.map((w) => (
                  <li key={w.name}>
                    <button className="board board-cloth w-full !justify-start" disabled={!!busy} onClick={() => onPick(w.name)}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={w.icon} alt="" width={28} height={28} className="size-7" />
                      <span className="flex-1 text-left">{w.name}</span>
                      <span className="text-sm font-normal">{busy === w.name ? "Approve in your wallet…" : "Detected"}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          ) : here.mobile ? (
            <>
              <p className="mb-2 text-sm font-semibold">Open this page inside your wallet app</p>
              <div className="grid gap-2">
                <a className="board board-sea" href={`https://phantom.app/ul/browse/${enc(here.href)}?ref=${enc(here.origin)}`}>
                  Open in Phantom
                </a>
                <a className="board board-sea" href={`https://solflare.com/ul/v1/browse/${enc(here.href)}?ref=${enc(here.origin)}`}>
                  Open in Solflare
                </a>
              </div>
            </>
          ) : (
            <>
              <p className="mb-2 text-sm font-semibold">No Solana wallet found in this browser. Install one, then reload:</p>
              <div className="grid grid-cols-3 gap-2">
                {INSTALL.map((w) => (
                  <a key={w.name} className="board board-sea !px-2 text-sm" href={w.url} target="_blank" rel="noopener noreferrer">
                    {w.name}
                  </a>
                ))}
              </div>
            </>
          )}
          {error && (
            <p className="mt-3 border-2 border-coral bg-[#fde8e8] p-2 text-sm" role="alert">
              {error}
            </p>
          )}
          <p className="mt-3 text-sm leading-snug">
            Castaway Isles runs on <strong>Solana devnet</strong>. In Phantom: Settings, Developer settings, Testnet mode on, then pick Solana Devnet. Every fee is paid by the game.
          </p>
        </div>

        <div className="cloth mt-3 p-3">
          <p className="text-sm leading-snug">No wallet yet? Play with a devnet test wallet kept in this browser. It holds test tokens only.</p>
          <button className="board board-sun mt-2 w-full" onClick={onBurner}>
            {hasBurner ? "Use my devnet test wallet" : "Create a devnet test wallet"}
          </button>
        </div>
      </section>
    </div>
  );
}
