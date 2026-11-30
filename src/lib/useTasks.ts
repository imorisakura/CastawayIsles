"use client";

import { useCallback, useEffect, useState } from "react";
import { useGame } from "@/game/store";
import { TASK_BY_ID, periodOf, type TaskKind } from "@/game/tasks";
import { useWallet } from "@/lib/wallet/context";
import { announceRlo } from "@/lib/useRlo";
import { sfx } from "@/game/audio";

interface Meta {
  configured: boolean;
  periods: Record<TaskKind, string>;
  resets: { daily: number; weekly: number };
}

export const claimKey = (wallet: string | null, taskId: string, period: string) => `${wallet ?? "anon"}|${taskId}|${period}`;

/** Task periods from the server, claimed rewards from the chain, and claiming. */
export function useTasks() {
  const wallet = useWallet();
  const setClaims = useGame((s) => s.setClaims);
  const [meta, setMeta] = useState<Meta | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const r = await fetch(`/api/tasks${wallet.address ? `?owner=${wallet.address}` : ""}`, { cache: "no-store" });
      const d = (await r.json()) as Meta & { claimed: Record<string, string> };
      setMeta(d);
      if (wallet.address) {
        const mapped: Record<string, string> = {};
        for (const [k, sig] of Object.entries(d.claimed ?? {})) mapped[`${wallet.address}|${k}`] = sig;
        setClaims(mapped);
      }
    } catch {
      /* offline: keep what we have */
    }
  }, [wallet.address, setClaims]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const period = useCallback((kind: TaskKind) => meta?.periods[kind] ?? periodOf(kind), [meta]);

  const claim = useCallback(
    async (taskId: string) => {
      if (!wallet.address) throw new Error("Sign in first.");
      const task = TASK_BY_ID[taskId];
      setBusy(taskId);
      try {
        const r = await fetch("/api/tasks/claim", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ owner: wallet.address, taskId }) });
        const d = await r.json();
        if (d.signature) setClaims({ [claimKey(wallet.address, taskId, d.period ?? period(task.kind))]: d.signature });
        if (!r.ok) throw new Error(d.error ?? "Claim failed");
        announceRlo();
        sfx("coin");
        return d as { signature: string; reward: number };
      } finally {
        setBusy(null);
      }
    },
    [wallet.address, setClaims, period],
  );

  return { meta, busy, refresh, claim, period };
}
