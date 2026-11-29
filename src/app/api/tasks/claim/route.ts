import { connection } from "next/server";
import { LAMPORTS_PER_SOL } from "@solana/web3.js";
import { createAssociatedTokenAccountIdempotentInstruction, createTransferCheckedInstruction } from "@solana/spl-token";
import { RLO_DECIMALS } from "@/game/data";
import { TASK_BY_ID, claimMemo, periodOf } from "@/game/tasks";
import { MemoProgramIx } from "@/lib/solana/memo";
import { TOKEN_PROGRAM, UNIT, ata, balanceOf, buildTx, claimedTasks, clientIp, conn, getMint, getTreasury, json, parseOwner, rateLimited, waitFor } from "@/lib/solana/server";

const inFlight = new Set<string>();

/**
 * Pays a task reward from the pool. The amount and the period come from the server's own task
 * table and clock. Each wallet can claim a task once per period; the memo on the payout is the
 * record that is checked next time. Task progress itself is played in the browser, so this is a
 * devnet test reward, not a proof of play.
 */
export async function POST(req: Request) {
  await connection();
  const mint = getMint();
  const pool = getTreasury();
  if (!mint || !pool) return json({ error: "RLO is not deployed on this server yet." }, 503);
  const body = (await req.json().catch(() => ({}))) as { owner?: string; taskId?: string };
  const owner = parseOwner(body.owner);
  const task = TASK_BY_ID[body.taskId ?? ""];
  if (!owner) return json({ error: "Invalid wallet address." }, 400);
  if (!task) return json({ error: "Unknown task." }, 400);
  if (rateLimited(`ip:${clientIp(req)}`, 30, 10 * 60_000) || rateLimited(`owner:${owner.toBase58()}`, 20, 10 * 60_000)) {
    return json({ error: "Too many claims. Try again in a few minutes." }, 429);
  }

  const period = periodOf(task.kind);
  const key = `${owner.toBase58()}|${task.id}|${period}`;
  if (inFlight.has(key)) return json({ error: "This claim is already being sent." }, 409);
  inFlight.add(key);
  try {
    const done = await claimedTasks(owner, mint);
    if (done[`${task.id}|${period}`]) return json({ error: "Already claimed for this period.", signature: done[`${task.id}|${period}`] }, 409);

    const amount = BigInt(task.reward) * UNIT;
    const [sol, rlo] = await Promise.all([conn.getBalance(pool.publicKey, "confirmed"), balanceOf(pool.publicKey, mint)]);
    if (sol < 0.01 * LAMPORTS_PER_SOL) return json({ error: "The reward pool is out of devnet SOL for fees." }, 503);
    if (rlo < amount) return json({ error: "The reward pool is out of RLO." }, 503);

    const to = ata(owner, mint);
    const { tx } = await buildTx(
      [
        createAssociatedTokenAccountIdempotentInstruction(pool.publicKey, to, owner, mint, TOKEN_PROGRAM),
        createTransferCheckedInstruction(ata(pool.publicKey, mint), mint, to, pool.publicKey, amount, RLO_DECIMALS, [], TOKEN_PROGRAM),
        MemoProgramIx(claimMemo(task.id, period), pool.publicKey),
      ],
      pool.publicKey,
    );
    tx.sign([pool]);
    const signature = await conn.sendRawTransaction(tx.serialize());
    await waitFor(signature);
    return json({ ok: true, signature, taskId: task.id, period, reward: task.reward });
  } catch (e) {
    return json({ error: (e as Error).message }, 502);
  } finally {
    inFlight.delete(key);
  }
}
