import { connection } from "next/server";
import { createAssociatedTokenAccountIdempotentInstruction, createTransferCheckedInstruction } from "@solana/spl-token";
import { FAUCET_AMOUNT, RLO_DECIMALS } from "@/game/data";
import { TOKEN_PROGRAM, UNIT, ata, balanceOf, buildTx, clientIp, conn, getMint, getTreasury, json, parseOwner, rateLimited, waitFor } from "@/lib/solana/server";

/** Sends FAUCET_AMOUNT devnet RLO to a player whose balance is under 50. The treasury pays the fee. */
export async function POST(req: Request) {
  await connection();
  const mint = getMint();
  const treasury = getTreasury();
  if (!mint || !treasury) return json({ error: "RLO is not deployed on this server yet." }, 503);
  const body = (await req.json().catch(() => ({}))) as { owner?: string };
  const owner = parseOwner(body.owner);
  if (!owner) return json({ error: "Invalid wallet address." }, 400);
  if (rateLimited(`faucet:${clientIp(req)}`, 5, 60 * 60_000)) return json({ error: "The faucet allows 5 claims an hour per connection." }, 429);
  try {
    const bal = await balanceOf(owner, mint);
    if (bal >= 50n * UNIT) return json({ error: "You already have 50 RLO or more. The faucet tops up empty wallets only." }, 429);
    const to = ata(owner, mint);
    const { tx } = await buildTx(
      [
        createAssociatedTokenAccountIdempotentInstruction(treasury.publicKey, to, owner, mint, TOKEN_PROGRAM),
        createTransferCheckedInstruction(ata(treasury.publicKey, mint), mint, to, treasury.publicKey, BigInt(FAUCET_AMOUNT) * UNIT, RLO_DECIMALS, [], TOKEN_PROGRAM),
      ],
      treasury.publicKey,
    );
    tx.sign([treasury]);
    const signature = await conn.sendRawTransaction(tx.serialize());
    await waitFor(signature);
    return json({ ok: true, signature, amount: FAUCET_AMOUNT });
  } catch (e) {
    return json({ error: (e as Error).message }, 502);
  }
}
