import { connection } from "next/server";
import { LAMPORTS_PER_SOL, SystemProgram } from "@solana/web3.js";
import { createAssociatedTokenAccountIdempotentInstruction, createTransferCheckedInstruction } from "@solana/spl-token";
import { FAUCET_RLO, FAUCET_SOL, RLO_DECIMALS } from "@/game/data";
import { MemoProgramIx } from "@/lib/solana/memo";
import { FAUCET_MEMO, TOKEN_PROGRAM, UNIT, ata, balanceOf, buildTx, clientIp, conn, getMint, getTreasury, json, parseOwner, rateLimited, readLedger, waitFor } from "@/lib/solana/server";

const inFlight = new Set<string>();

/**
 * Starter faucet: once per wallet, ever. Sends FAUCET_SOL devnet SOL and FAUCET_RLO RLO from the
 * pool in one transaction, tagged with a memo on the player's RLO account. That memo is the record
 * checked on every later request, so a wallet that has claimed can never claim again.
 */
export async function POST(req: Request) {
  await connection();
  const mint = getMint();
  const pool = getTreasury();
  if (!mint || !pool) return json({ error: "RLO is not deployed on this server yet." }, 503);
  const body = (await req.json().catch(() => ({}))) as { owner?: string };
  const owner = parseOwner(body.owner);
  if (!owner) return json({ error: "Invalid wallet address." }, 400);
  if (owner.equals(pool.publicKey)) return json({ error: "The pool cannot claim from itself." }, 400);
  if (rateLimited(`faucet:${clientIp(req)}`, 3, 60 * 60_000)) return json({ error: "Too many faucet claims from this connection. Try again in an hour." }, 429);

  const who = owner.toBase58();
  if (inFlight.has(who)) return json({ error: "Your claim is already being sent." }, 409);
  inFlight.add(who);
  try {
    const ledger = await readLedger(owner, mint);
    if (ledger.faucet) return json({ error: "This wallet already claimed the starter faucet.", signature: ledger.faucet }, 409);

    const lamports = Math.round(FAUCET_SOL * LAMPORTS_PER_SOL);
    const amount = BigInt(FAUCET_RLO) * UNIT;
    const [sol, rlo] = await Promise.all([conn.getBalance(pool.publicKey, "confirmed"), balanceOf(pool.publicKey, mint)]);
    if (sol < lamports + 0.02 * LAMPORTS_PER_SOL) return json({ error: "The faucet pool is out of devnet SOL. Try again later." }, 503);
    if (rlo < amount) return json({ error: "The faucet pool is out of RLO. Try again later." }, 503);

    const to = ata(owner, mint);
    const { tx } = await buildTx(
      [
        createAssociatedTokenAccountIdempotentInstruction(pool.publicKey, to, owner, mint, TOKEN_PROGRAM),
        createTransferCheckedInstruction(ata(pool.publicKey, mint), mint, to, pool.publicKey, amount, RLO_DECIMALS, [], TOKEN_PROGRAM),
        SystemProgram.transfer({ fromPubkey: pool.publicKey, toPubkey: owner, lamports }),
        MemoProgramIx(FAUCET_MEMO, pool.publicKey),
      ],
      pool.publicKey,
    );
    tx.sign([pool]);
    const signature = await conn.sendRawTransaction(tx.serialize());
    await waitFor(signature);
    return json({ ok: true, signature, sol: FAUCET_SOL, rlo: FAUCET_RLO });
  } catch (e) {
    return json({ error: (e as Error).message }, 502);
  } finally {
    inFlight.delete(who);
  }
}
