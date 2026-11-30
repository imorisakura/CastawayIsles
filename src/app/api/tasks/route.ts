import { connection } from "next/server";
import { cached, claimedTasks, clientIp, getMint, getTreasury, json, parseOwner, rateLimited } from "@/lib/solana/server";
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
  if (rateLimited(`tasks:${clientIp(req)}`, 90, 60_000)) return json({ ...base, error: "Too many requests." }, 429);
  try {
    return json({ ...base, claimed: await cached(`tasks:${owner.toBase58()}`, 4000, () => claimedTasks(owner, mint)) });
  } catch (e) {
    console.error("tasks", e);
    return json({ ...base, error: "Devnet did not answer." }, 502);
  }
}
