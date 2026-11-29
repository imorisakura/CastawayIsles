import { connection } from "next/server";
import { balanceOf, getMint, getTreasury, json, parseOwner, UNIT } from "@/lib/solana/server";

/** RLO status and a player's balance. RLO is a Solana devnet test token with no value. */
export async function GET(req: Request) {
  await connection();
  const mint = getMint();
  const treasury = getTreasury();
  const owner = parseOwner(new URL(req.url).searchParams.get("owner"));
  const base = { configured: !!(mint && treasury), mint: mint?.toBase58() ?? null, treasury: treasury?.publicKey.toBase58() ?? null, cluster: "devnet" };
  if (!mint || !owner) return json({ ...base, balance: null });
  try {
    const raw = await balanceOf(owner, mint);
    return json({ ...base, balance: Number(raw) / Number(UNIT) });
  } catch (e) {
    return json({ ...base, balance: null, error: (e as Error).message }, 502);
  }
}
