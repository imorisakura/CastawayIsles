import { connection } from "next/server";
import { VersionedTransaction } from "@solana/web3.js";
import { SHOP } from "@/game/data";
import { PublicKey } from "@solana/web3.js";
import { conn, forget, getMint, getTreasury, hashMessage, json, readJson, readLedger, readOrder, stockLeft, waitFor } from "@/lib/solana/server";

/**
 * Receives the player-signed purchase, checks it is exactly the transaction the server built
 * (same message, signed by the buyer and the treasury), sends it and waits for confirmation.
 */
export async function POST(req: Request) {
  await connection();
  const treasury = getTreasury();
  if (!treasury) return json({ error: "RLO is not deployed on this server yet." }, 503);
  const body = await readJson<{ tx: string; order: string }>(req);
  if (typeof body.tx !== "string" || typeof body.order !== "string" || body.tx.length > 3000) return json({ error: "Malformed request." }, 400);
  const order = body.order ? readOrder(body.order) : null;
  if (!order || !body.tx) return json({ error: "This order expired. Please try again." }, 400);
  let tx: VersionedTransaction;
  try {
    tx = VersionedTransaction.deserialize(Buffer.from(body.tx, "base64"));
  } catch {
    return json({ error: "Malformed transaction." }, 400);
  }
  if (hashMessage(tx) !== order.msgHash) return json({ error: "The signed transaction does not match the order." }, 400);
  const signers = tx.message.staticAccountKeys.slice(0, tx.message.header.numRequiredSignatures).map((k) => k.toBase58());
  if (signers[0] !== treasury.publicKey.toBase58() || !signers.includes(order.owner)) return json({ error: "Unexpected signers." }, 400);
  const item = SHOP.find((s) => s.id === order.shopId)!;
  try {
    // Stock again, in case several orders were opened at once.
    const mint = getMint();
    if (mint && !stockLeft(await readLedger(new PublicKey(order.owner), mint), item)) return json({ error: "Out of stock for this wallet." }, 409);
    const signature = await conn.sendRawTransaction(tx.serialize());
    await waitFor(signature);
    forget(order.owner);
    return json({ ok: true, signature, shopId: item.id, item: item.item, qty: item.qty });
  } catch (e) {
    console.error("shop submit", e);
    return json({ error: "The purchase could not be sent. Nothing was charged; try again." }, 502);
  }
}
