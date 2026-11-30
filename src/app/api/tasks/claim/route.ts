import { connection } from "next/server";
import { LAMPORTS_PER_SOL } from "@solana/web3.js";
import { createAssociatedTokenAccountIdempotentInstruction, createTransferCheckedInstruction } from "@solana/spl-token";
import { RLO_DECIMALS } from "@/game/data";
import { TASK_BY_ID, claimMemo, periodOf } from "@/game/tasks";
import { MemoProgramIx } from "@/lib/solana/memo";
import {
  TOKEN_PROGRAM,
  UNIT,
  ata,
  balanceOf,
  buildTx,
  claimLock,
  claimedTasks,
  clientIp,
  conn,
  forget,
  getMint,
  getTreasury,
  json,
  lockTaken,
  parseOwner,
  rateLimited,
  readJson,
  waitFor,
} from "@/lib/solana/server";

const inFlight = new Set<string>();

/**
 * Pays a task or hidden-gem reward from the pool. The amount and the period come from the
 * server's own table and clock, never from the request. Once per wallet per period is enforced on
 * chain by a lock account created in the payout transaction, so racing requests (even on several
 * server instances) cannot be paid twice. Progress is played in the browser: these are devnet test
 * rewards, not proof of play.
 */
export async function POST(req: Request) {
  await connection();
  const mint = getMint();
  const pool = getTreasury();
  if (!mint || !pool) return json({ error: "RLO is not deployed on this server yet." }, 503);
  const body = await readJson<{ owner: string; taskId: string }>(req);
  const owner = parseOwner(body.owner);
  const id = typeof body.taskId === "string" ? body.taskId : "";
  const task = Object.hasOwn(TASK_BY_ID, id) ? TASK_BY_ID[id] : undefined;
  if (!owner) return json({ error: "Invalid wallet address." }, 400);
  if (!task) return json({ error: "Unknown task." }, 400);
  if (owner.equals(pool.publicKey)) return json({ error: "The pool cannot claim from itself." }, 400);
  if (rateLimited(`ip:${clientIp(req)}`, 30, 10 * 60_000) || rateLimited(`owner:${owner.toBase58()}`, 20, 10 * 60_000)) {
    return json({ error: "Too many claims. Try again in a few minutes." }, 429);
  }

  const period = periodOf(task.kind);
  const key = `${owner.toBase58()}|${task.id}|${period}`;
  if (inFlight.has(key)) return json({ error: "This claim is already being sent." }, 409);
  inFlight.add(key);
  let lock: Awaited<ReturnType<typeof claimLock>> | null = null;
  try {
    lock = await claimLock(pool.publicKey, `task|${task.id}|${period}|${owner.toBase58()}`);
    if (await lock.used()) return json({ error: "Already claimed for this period." }, 409);
    const done = await claimedTasks(owner, mint);
    if (done[`${task.id}|${period}`]) return json({ error: "Already claimed for this period.", signature: done[`${task.id}|${period}`] }, 409);

    const amount = BigInt(task.reward) * UNIT;
    const [sol, rlo] = await Promise.all([conn.getBalance(pool.publicKey, "confirmed"), balanceOf(pool.publicKey, mint)]);
    if (sol < 0.05 * LAMPORTS_PER_SOL) return json({ error: "The reward pool is out of devnet SOL for fees." }, 503);
    if (rlo < amount) return json({ error: "The reward pool is out of RLO." }, 503);

    const to = ata(owner, mint);
    const { tx } = await buildTx(
      [
        lock.ix,
        createAssociatedTokenAccountIdempotentInstruction(pool.publicKey, to, owner, mint, TOKEN_PROGRAM),
        createTransferCheckedInstruction(ata(pool.publicKey, mint), mint, to, pool.publicKey, amount, RLO_DECIMALS, [], TOKEN_PROGRAM),
        MemoProgramIx(claimMemo(task.id, period), pool.publicKey),
      ],
      pool.publicKey,
    );
    tx.sign([pool]);
    const signature = await conn.sendRawTransaction(tx.serialize());
    await waitFor(signature);
    forget(owner.toBase58());
    return json({ ok: true, signature, taskId: task.id, period, reward: task.reward });
  } catch (e) {
    // Whatever the error says, if the lock now exists the claim already happened.
    if (lockTaken(e) || (lock && (await lock.used().catch(() => false)))) return json({ error: "Already claimed for this period." }, 409);
    console.error("claim", e);
    return json({ error: "The reward could not be sent right now. Try again in a minute." }, 502);
  } finally {
    inFlight.delete(key);
  }
}
