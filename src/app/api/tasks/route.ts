import { connection } from "next/server";
import { claimedTasks, getMint, getTreasury, json, parseOwner } from "@/lib/solana/server";
import { dayKey, nextReset, weekKey } from "@/game/tasks";

/** Current task periods and, for a wallet, which rewards it has already claimed. */
export async function GET(req: Request) {
  await connection();
  const now = new Date();
  const base = {
    configured: !!(getMint() && getTreasury()),
    periods: { daily: dayKey(now), weekly: weekKey(now), once: "once", survivor: "once", gem: "once" },
    resets: { daily: nextReset("daily", now), weekly: nextReset("weekly", now) },
    claimed: {} as Record<string, string>,
  };
  const owner = parseOwner(new URL(req.url).searchParams.get("owner"));
  const mint = getMint();
  if (!owner || !mint) return json(base);
  try {
    return json({ ...base, claimed: await claimedTasks(owner, mint) });
  } catch (e) {
    return json({ ...base, error: (e as Error).message }, 502);
  }
}
