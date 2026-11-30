"use client";

import { useEffect, useState } from "react";

export interface Stats {
  configured: boolean;
  error?: string;
  mint?: string;
  pool?: string;
  supply?: number;
  decimals?: number;
  poolRlo?: number;
  poolSol?: number;
  window?: number;
  faucets?: number;
  tasks?: number;
  taskRlo?: number;
  purchases?: number;
  spent?: number;
  events?: { kind: "faucet" | "task" | "shop"; label: string; amount: number; signature: string; time: number | null }[];
}

let shared: Promise<Stats> | null = null;
const load = () => (shared ??= fetch("/api/stats").then((r) => r.json() as Promise<Stats>).catch(() => ({ configured: false, error: "offline" })));

/** On-chain game stats from the pool, fetched once per page and refreshed every minute. */
export function useStats() {
  const [stats, setStats] = useState<Stats | null>(null);
  useEffect(() => {
    let alive = true;
    load().then((s) => alive && setStats(s));
    const t = setInterval(() => {
      shared = null;
      load().then((s) => alive && setStats(s));
    }, 60_000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);
  return stats;
}
