import { connection } from "next/server";
import { createTransferCheckedInstruction } from "@solana/spl-token";
import { MemoProgramIx } from "@/lib/solana/memo";
import { RLO_DECIMALS, SHOP } from "@/game/data";
import { TOKEN_PROGRAM, UNIT, ata, balanceOf, buildTx, clientIp, getMint, getTreasury, hashMessage, json, parseOwner, rateLimited, readJson, readLedger, shopMemo, signOrder, stockLeft } from "@/lib/solana/server";

/**
 * Builds the purchase transaction: the player's RLO goes to the treasury, the treasury pays the
 * network fee. The server pre-signs as fee payer and returns it for the player's wallet to sign.
 * Stock is per wallet (daily or lifetime, see SHOP) and counted from the purchase memos on chain.
 */
export async function POST(req: Request) {
  await connection();
  const mint = getMint();
  const treasury = getTreasury();
  if (!mint || !treasury) return json({ error: "RLO is not deployed on this server yet." }, 503);
  const body = await readJson<{ owner: string; shopId: string }>(req);
  const owner = parseOwner(body.owner);
  const item = SHOP.find((s) => s.id === body.shopId);
  if (!owner || !item) return json({ error: "Unknown wallet or item." }, 400);
  if (rateLimited(`order:${clientIp(req)}`, 40, 10 * 60_000)) return json({ error: "Too many orders. Try again in a few minutes." }, 429);
  const amount = BigInt(item.price) * UNIT;
  try {
    const today = new Date().toISOString().slice(0, 10);
    const [bal, ledger] = await Promise.all([balanceOf(owner, mint), readLedger(owner, mint, today)]);
    if (!stockLeft(ledger, item)) {
      return json({ error: item.limit.per === "day" ? `Marlo is out of ${item.label.toLowerCase()} for you today. Stock returns at 00:00 UTC.` : `You already bought the ${item.label.toLowerCase()}.` }, 409);
    }
    if (bal < amount) return json({ error: `Not enough RLO. ${item.label} costs ${item.price} RLO.` }, 402);
    const nonce = crypto.randomUUID().slice(0, 8);
    const { tx } = await buildTx(
      [
        createTransferCheckedInstruction(ata(owner, mint), mint, ata(treasury.publicKey, mint), owner, amount, RLO_DECIMALS, [], TOKEN_PROGRAM),
        MemoProgramIx(shopMemo(item.id, today, nonce), owner),
      ],
      treasury.publicKey,
    );
    tx.sign([treasury]);
    const order = signOrder({ shopId: item.id, owner: owner.toBase58(), amount: amount.toString(), msgHash: hashMessage(tx), exp: Date.now() + 90_000 });
    return json({ tx: Buffer.from(tx.serialize()).toString("base64"), order, price: item.price });
  } catch (e) {
    return json({ error: (e as Error).message }, 502);
  }
}
