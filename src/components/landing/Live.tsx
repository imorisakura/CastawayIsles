"use client";

import { useState } from "react";
import { explorerAddress, explorerTx, shortAddress } from "@/lib/solana/config";
import { Rlo, Sprite } from "../ui";
import { useStats } from "./useStats";

const fmt = (n: number | undefined, d = 0) => (n === undefined ? "…" : n.toLocaleString("en-US", { maximumFractionDigits: d }));

function ago(sec: number | null) {
  if (!sec) return "";
  const m = Math.max(0, Math.round((Date.now() / 1000 - sec) / 60));
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  return h < 48 ? `${h} h ago` : `${Math.round(h / 24)} d ago`;
}

/** Four numbers read from the pool on devnet. */
export function StatStrip() {
  const s = useStats();
  const items = [
    { label: "RLO in the pool", value: fmt(s?.poolRlo), icon: "coin" },
    { label: "Starter faucet claims", value: fmt(s?.faucets), icon: "item_water_flask" },
    { label: "RLO paid for tasks", value: fmt(s?.taskRlo), icon: "chest" },
    { label: "Market purchases", value: fmt(s?.purchases), icon: "trader" },
  ];
  return (
    <div className="plank mx-auto w-full max-w-6xl p-3 pt-4">
      <ul className="grid grid-cols-2 gap-2 md:grid-cols-4">
        {items.map((i) => (
          <li key={i.label} className="cloth flex items-center gap-3 p-3">
            <span className="grid w-10 shrink-0 place-items-center">
              <Sprite name={i.icon} size={i.icon === "trader" ? 40 : 28} />
            </span>
            <span>
              <span className="block text-2xl leading-none font-bold tabular-nums">{s?.configured === false ? "0" : i.value}</span>
              <span className="text-xs">{i.label}</span>
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs font-semibold text-cloth [text-shadow:1px_1px_0_var(--color-ink)]">
        {s?.error
          ? "Devnet is not answering right now. Numbers will appear when it does."
          : s?.window !== undefined
            ? `Read live from the last ${s.window} transactions of the game pool on Solana devnet.`
            : "Reading the game pool on Solana devnet…"}{" "}
        {s?.pool && (
          <a className="underline underline-offset-2" href={explorerAddress(s.pool)} target="_blank" rel="noopener noreferrer">
            View the pool
          </a>
        )}
      </p>
    </div>
  );
}

/** The latest faucet claims, task rewards and purchases, decoded from on-chain memos. */
export function ActivityFeed() {
  const s = useStats();
  const events = s?.events ?? [];
  return (
    <div className="plank p-3 pt-4">
      <h3 className="mb-2 text-lg font-bold text-cloth [text-shadow:2px_2px_0_var(--color-ink)]">Latest on devnet</h3>
      {events.length === 0 ? (
        <p className="cloth p-3 text-sm">{s ? "No activity yet. Be the first castaway to claim the faucet." : "Reading the chain…"}</p>
      ) : (
        <ul className="space-y-1.5">
          {events.map((e) => (
            <li key={e.signature} className="cloth flex items-center gap-3 p-2 text-sm">
              <Sprite name={e.kind === "faucet" ? "item_water_flask" : e.kind === "task" ? "chest" : "coin"} size={20} />
              <span className="min-w-0 flex-1 truncate">{e.label}</span>
              <span className="hidden sm:inline">
                <Rlo amount={e.kind === "shop" ? `-${e.amount}` : `+${e.amount}`} />
              </span>
              <a className="text-xs underline underline-offset-2" href={explorerTx(e.signature)} target="_blank" rel="noopener noreferrer">
                {ago(e.time) || shortAddress(e.signature)}
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** RLO token facts, with the mint and pool read from the server. */
export function TokenCard() {
  const s = useStats();
  const [copied, setCopied] = useState(false);
  const rows: [string, React.ReactNode][] = [
    ["Name", "RLO Devnet Test Coin"],
    ["Symbol", "RLO"],
    ["Standard", "Token-2022 with on-chain metadata"],
    ["Network", "Solana devnet only"],
    ["Decimals", s?.decimals ?? 6],
    ["Supply", s?.supply !== undefined ? `${fmt(s.supply)} RLO` : "…"],
    [
      "Game pool",
      s?.pool ? (
        <a className="underline underline-offset-2" href={explorerAddress(s.pool)} target="_blank" rel="noopener noreferrer">
          {shortAddress(s.pool)}
        </a>
      ) : (
        "…"
      ),
    ],
  ];
  return (
    <div className="plank p-4 pt-5">
      <div className="flex items-center gap-3">
        <Sprite name="coin" size={40} />
        <div>
          <h3 className="text-xl font-bold text-cloth [text-shadow:2px_2px_0_var(--color-ink)]">RLO</h3>
          <p className="text-sm font-semibold text-cloth [text-shadow:1px_1px_0_var(--color-ink)]">A test token with no monetary value.</p>
        </div>
      </div>
      <dl className="cloth mt-3 divide-y-2 divide-cloth-dark text-sm">
        {rows.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-3 px-3 py-1.5">
            <dt>{k}</dt>
            <dd className="text-right font-semibold">{v}</dd>
          </div>
        ))}
      </dl>
      {s?.mint && (
        <div className="cloth mt-3 flex flex-wrap items-center gap-2 p-2 text-xs">
          <span className="font-semibold">Mint</span>
          <code className="min-w-0 flex-1 truncate">{s.mint}</code>
          <button
            className="board board-cloth !min-h-8 text-xs"
            onClick={() => {
              void navigator.clipboard?.writeText(s.mint!);
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
          >
            {copied ? "Copied" : "Copy"}
          </button>
          <a className="board board-sea !min-h-8 text-xs" href={explorerAddress(s.mint)} target="_blank" rel="noopener noreferrer">
            Explorer
          </a>
        </div>
      )}
    </div>
  );
}
