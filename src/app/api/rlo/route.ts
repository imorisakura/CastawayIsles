import { connection } from "next/server";
import { LAMPORTS_PER_SOL } from "@solana/web3.js";
import { SHOP } from "@/game/data";
import { balanceOf, cached, clientIp, conn, getMint, getTreasury, json, parseOwner, rateLimited, readLedger, stockLeft, UNIT } from "@/lib/solana/server";

/**
 * RLO status and, for a wallet: RLO and SOL balances, the starter faucet claim and shop stock left.
 * RLO is a Solana devnet test token with no value.
 */
export async function GET(req: Request) {
  await connection();
  const mint = getMint();
  const treasury = getTreasury();
  const owner = parseOwner(new URL(req.url).searchParams.get("owner"));
  const base = { configured: !!(mint && treasury), mint: mint?.toBase58() ?? null, treasury: treasury?.publicKey.toBase58() ?? null, cluster: "devnet" };
  const empty = { balance: null, sol: null, faucet: null, stock: null };
  if (!mint || !owner) return json({ ...base, ...empty });
  if (rateLimited(`rlo:${clientIp(req)}`, 90, 60_000)) return json({ ...base, ...empty, error: "Too many requests." }, 429);
  try {
    const [raw, lamports, ledger] = await cached(`rlo:${owner.toBase58()}`, 4000, () => Promise.all([balanceOf(owner, mint), conn.getBalance(owner, "confirmed"), readLedger(owner, mint)]));
    return json({
      ...base,
      balance: Number(raw) / Number(UNIT),
      sol: lamports / LAMPORTS_PER_SOL,
      faucet: ledger.faucet,
      stock: Object.fromEntries(SHOP.map((s) => [s.id, stockLeft(ledger, s)])),
    });
  } catch (e) {
    console.error("rlo", e);
    return json({ ...base, ...empty, error: "Devnet did not answer." }, 502);
  }
}
