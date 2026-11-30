import { connection } from "next/server";
import { LAMPORTS_PER_SOL } from "@solana/web3.js";
import { SHOP } from "@/game/data";
import { TASK_BY_ID } from "@/game/tasks";
import { FAUCET_MEMO, UNIT, ata, balanceOf, conn, getMint, getTreasury } from "@/lib/solana/server";

export interface Activity {
  kind: "faucet" | "task" | "shop";
  label: string;
  amount: number;
  signature: string;
  time: number | null;
}

let cache: { at: number; body: unknown } | null = null;

/**
 * Public game stats read from the pool's RLO account on devnet: faucet claims, task rewards and
 * market purchases, decoded from their memos, plus pool balances and the token supply.
 * Cached for 30 seconds per instance to stay inside the public RPC limits.
 */
export async function GET() {
  await connection();
  const headers = { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60" };
  if (cache && Date.now() - cache.at < 30_000) return Response.json(cache.body, { headers });
  const mint = getMint();
  const pool = getTreasury();
  if (!mint || !pool) return Response.json({ configured: false }, { headers });
  try {
    const [sigs, supply, poolRlo, poolSol] = await Promise.all([
      conn.getSignaturesForAddress(ata(pool.publicKey, mint), { limit: 500 }, "confirmed"),
      conn.getTokenSupply(mint),
      balanceOf(pool.publicKey, mint),
      conn.getBalance(pool.publicKey, "confirmed"),
    ]);
    const events: Activity[] = [];
    let faucets = 0;
    let taskRlo = 0;
    let tasks = 0;
    let purchases = 0;
    let spent = 0;
    for (const s of sigs) {
      if (s.err || !s.memo) continue;
      const t = s.memo.match(/castaway:task:([a-z0-9_]+):/);
      const shop = s.memo.match(/castaway:shop:([a-z0-9_]+):/);
      let e: Activity | null = null;
      if (s.memo.includes(FAUCET_MEMO)) {
        faucets++;
        e = { kind: "faucet", label: "Starter faucet claimed", amount: 10, signature: s.signature, time: s.blockTime ?? null };
      } else if (t && TASK_BY_ID[t[1]]) {
        tasks++;
        taskRlo += TASK_BY_ID[t[1]].reward;
        e = { kind: "task", label: `Task reward: ${TASK_BY_ID[t[1]].label}`, amount: TASK_BY_ID[t[1]].reward, signature: s.signature, time: s.blockTime ?? null };
      } else if (shop) {
        const item = SHOP.find((x) => x.id === shop[1]);
        if (item) {
          purchases++;
          spent += item.price;
          e = { kind: "shop", label: `Bought from Marlo: ${item.label}`, amount: item.price, signature: s.signature, time: s.blockTime ?? null };
        }
      }
      if (e && events.length < 12) events.push(e);
    }
    const body = {
      configured: true,
      mint: mint.toBase58(),
      pool: pool.publicKey.toBase58(),
      supply: Number(supply.value.uiAmount ?? 0),
      decimals: supply.value.decimals,
      poolRlo: Number(poolRlo) / Number(UNIT),
      poolSol: poolSol / LAMPORTS_PER_SOL,
      window: sigs.length,
      faucets,
      tasks,
      taskRlo,
      purchases,
      spent,
      events,
    };
    cache = { at: Date.now(), body };
    return Response.json(body, { headers });
  } catch (e) {
    return Response.json({ configured: true, error: (e as Error).message }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
