"use client";

import { useEffect, useState } from "react";
import { useHud } from "@/game/hud";
import { progressOf, useGame } from "@/game/store";
import { KIND_LABEL, TASKS, nextReset, type TaskKind } from "@/game/tasks";
import { explorerTx } from "@/lib/solana/config";
import { claimKey, useTasks } from "@/lib/useTasks";
import { useWallet } from "@/lib/wallet/context";
import { FaucetCard } from "../FaucetCard";
import { Plank, Rlo, Sprite } from "../ui";

const KINDS: TaskKind[] = ["gem", "daily", "weekly", "once", "survivor"];

const BLURB: Record<TaskKind, string> = {
  daily: "Fresh every day at 00:00 UTC.",
  weekly: "Fresh every Monday at 00:00 UTC.",
  once: "One reward per wallet for each first.",
  survivor: "One reward per wallet for how long a single castaway lasts.",
  gem: "A gem waits deep in the cave on every island, each worth 1000 devnet RLO once per wallet. Look for a glint in the dark.",
};

function until(ms: number) {
  const m = Math.max(0, Math.round((ms - Date.now()) / 60_000));
  const d = Math.floor(m / 1440);
  const h = Math.floor((m % 1440) / 60);
  return d ? `${d}d ${h}h` : `${h}h ${m % 60}m`;
}

/** Daily, weekly and one-time tasks and survivor rewards, paid in devnet RLO from the game pool. */
export function TasksPanel() {
  const wallet = useWallet();
  const tally = useGame((s) => s.tally);
  const claims = useGame((s) => s.claims);
  const { meta, busy, claim, period } = useTasks();
  const [kind, setKind] = useState<TaskKind>(useHud.getState().gemFound !== null ? "gem" : "daily");
  const [note, setNote] = useState<{ text: string; sig?: string; bad?: boolean } | null>(null);
  const [, setNow] = useState(0);
  const close = () => useGame.getState().setPanel(null);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);

  const p = progressOf(tally);
  const rows = TASKS.filter((t) => t.kind === kind);
  const ready = (k: TaskKind) =>
    TASKS.filter((t) => t.kind === k && t.progress(p) >= t.goal && !claims[claimKey(wallet.address, t.id, period(k))]).length;

  return (
    <Plank title="Tasks and rewards" onClose={close} className="w-[min(94vw,640px)]">
      <FaucetCard hideWhenClaimed />
      <div className="mb-3 flex flex-wrap gap-2" role="tablist" aria-label="Task types">
        {KINDS.map((k) => {
          const n = ready(k);
          return (
            <button key={k} role="tab" aria-selected={kind === k} onClick={() => setKind(k)} className={`board ${kind === k ? "board-sun" : "board-cloth"} !min-h-9 text-sm`}>
              {KIND_LABEL[k]}
              {n > 0 && <span className="bg-ink px-1.5 text-xs text-sand tabular-nums">{n}</span>}
            </button>
          );
        })}
      </div>

      <p className="mb-2 flex flex-wrap justify-between gap-x-3 text-sm text-ink">
        <span>{BLURB[kind]}</span>
        {(kind === "daily" || kind === "weekly") && <span className="tabular-nums">Resets in {until(meta?.resets[kind] ?? nextReset(kind))}</span>}
      </p>

      <ul className="grid max-h-[46vh] gap-2 overflow-y-auto pr-1">
        {rows.map((t) => {
          const have = Math.min(t.goal, t.progress(p));
          const done = have >= t.goal;
          const sig = claims[claimKey(wallet.address, t.id, period(t.kind))];
          return (
            <li key={t.id} className="cloth flex items-center gap-3 p-2">
              <span className="grid w-10 shrink-0 place-items-center">
                <Sprite name={t.icon} size={t.icon === "raft" || t.icon === "trader" ? 40 : 28} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-baseline justify-between gap-x-2">
                  <span className="font-bold leading-tight">{t.label}</span>
                  <Rlo amount={t.reward} className="text-sm" />
                </p>
                <p className="text-xs leading-snug">{t.desc}</p>
                <div className="mt-1 flex items-center gap-2">
                  <span className="relative h-2.5 flex-1 border-2 border-ink bg-ink/20" role="progressbar" aria-valuemin={0} aria-valuemax={t.goal} aria-valuenow={have} aria-label={t.label}>
                    <span className={`absolute inset-y-0 left-0 ${done ? "bg-palm" : "bg-sunset"}`} style={{ width: `${(have / t.goal) * 100}%` }} />
                  </span>
                  <span className="w-14 text-right text-xs tabular-nums">
                    {have} / {t.goal}
                  </span>
                </div>
              </div>
              <div className="w-24 shrink-0 text-right">
                {sig ? (
                  <a className="text-xs underline underline-offset-2" href={explorerTx(sig)} target="_blank" rel="noopener noreferrer">
                    Claimed
                  </a>
                ) : !done ? (
                  <span className="text-xs opacity-70">In progress</span>
                ) : !wallet.address ? (
                  <button className="board board-sea !min-h-9 text-sm" onClick={wallet.login}>
                    Sign in
                  </button>
                ) : (
                  <button
                    className="board board-sun !min-h-9 text-sm"
                    disabled={!!busy || meta?.configured === false}
                    onClick={async () => {
                      setNote(null);
                      try {
                        const r = await claim(t.id);
                        setNote({ text: `${t.label}: ${r.reward} devnet RLO sent to your wallet.`, sig: r.signature });
                      } catch (e) {
                        setNote({ text: (e as Error).message, bad: true });
                      }
                    }}
                  >
                    {busy === t.id ? "Sending…" : "Claim"}
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      {meta?.configured === false && <p className="cloth mt-3 p-2 text-sm text-coral">Rewards open once RLO is deployed on this server. Progress is already counting.</p>}
      {note && (
        <p className={`cloth mt-3 p-2 text-sm ${note.bad ? "text-coral" : ""}`} role="status">
          {note.text}{" "}
          {note.sig && (
            <a className="underline underline-offset-2" href={explorerTx(note.sig)} target="_blank" rel="noopener noreferrer">
              View on Solana Explorer (devnet)
            </a>
          )}
        </p>
      )}
      <p className="mt-3 text-xs text-ink">Rewards are RLO, a Solana devnet test token with no value, paid from the game pool. Progress is kept in this browser.</p>
    </Plank>
  );
}
