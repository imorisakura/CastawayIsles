"use client";

import Link from "next/link";
import { shortAddress } from "@/lib/solana/config";
import { useWallet } from "@/lib/wallet/context";
import { Sprite } from "../ui";

const LINKS = [
  ["Islands", "#islands"],
  ["Survive", "#survive"],
  ["Market", "#market"],
  ["Rewards", "#rewards"],
  ["RLO", "#token"],
] as const;

export function Nav() {
  const wallet = useWallet();
  return (
    <header className="sticky top-0 z-30 border-b-4 border-bark-deep bg-bark text-cloth shadow-[0_4px_0_var(--color-ink)]">
      <nav className="mx-auto flex max-w-6xl items-center gap-4 px-4 py-2" aria-label="Main">
        <a href="#top" className="flex items-center gap-2 text-base font-bold whitespace-nowrap sm:text-lg">
          <Sprite name="coin" size={22} />
          Castaway Isles
        </a>
        <ul className="ml-4 hidden gap-4 text-sm lg:flex">
          {LINKS.map(([label, href]) => (
            <li key={href}>
              <a className="hover:text-flame" href={href}>
                {label}
              </a>
            </li>
          ))}
        </ul>
        <div className="ml-auto flex items-center gap-2">
          {wallet.address ? (
            <button className="board board-cloth !min-h-9 hidden text-sm sm:inline-flex" onClick={() => wallet.logout()} title="Sign out">
              {shortAddress(wallet.address)}
            </button>
          ) : (
            <button className="board board-sea !min-h-9 hidden text-sm sm:inline-flex" onClick={wallet.login}>
              {wallet.mode === "privy" ? "Sign in" : "Connect wallet"}
            </button>
          )}
          <Link href="/play" className="board board-sun !min-h-9 text-sm">
            Play now
          </Link>
        </div>
      </nav>
    </header>
  );
}
