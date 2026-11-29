/**
 * Server-only Solana helpers. The treasury key comes from TREASURY_SECRET_KEY (or, for local
 * development only, .secrets/treasury.json written by scripts/deploy-rlo.mjs) and never reaches the browser.
 * Confirmation polls over HTTP so it works without WebSockets (serverless, proxies).
 */
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { Connection, Keypair, PublicKey, TransactionMessage, VersionedTransaction, type TransactionInstruction } from "@solana/web3.js";
import { TOKEN_2022_PROGRAM_ID, getAssociatedTokenAddressSync } from "@solana/spl-token";
import bs58 from "bs58";
import { RLO_DECIMALS } from "@/game/data";
import { CLAIM_MEMO_RE } from "@/game/tasks";

const RPC = process.env.SOLANA_RPC_URL || process.env.NEXT_PUBLIC_SOLANA_RPC_URL || "https://api.devnet.solana.com";
export const conn = new Connection(RPC, "confirmed");
export const TOKEN_PROGRAM = TOKEN_2022_PROGRAM_ID;
export const UNIT = 10n ** BigInt(RLO_DECIMALS);

function readLocal(file: string) {
  try {
    return fs.readFileSync(path.join(process.cwd(), ".secrets", file), "utf8");
  } catch {
    return null;
  }
}

let treasury: Keypair | null | undefined;
export function getTreasury(): Keypair | null {
  if (treasury !== undefined) return treasury;
  const env = process.env.TREASURY_SECRET_KEY?.trim();
  try {
    if (env) treasury = Keypair.fromSecretKey(env.startsWith("[") ? Uint8Array.from(JSON.parse(env)) : bs58.decode(env));
    else {
      const local = readLocal("treasury.json");
      treasury = local ? Keypair.fromSecretKey(Uint8Array.from(JSON.parse(local))) : null;
    }
  } catch {
    treasury = null;
  }
  return treasury;
}

export function getMint(): PublicKey | null {
  const env = process.env.NEXT_PUBLIC_RLO_MINT?.trim();
  if (env) return new PublicKey(env);
  const local = readLocal("rlo-mint.json");
  return local ? new PublicKey(JSON.parse(local).mint) : null;
}

export const ata = (owner: PublicKey, mint: PublicKey) => getAssociatedTokenAddressSync(mint, owner, false, TOKEN_PROGRAM);

export async function balanceOf(owner: PublicKey, mint: PublicKey) {
  try {
    const b = await conn.getTokenAccountBalance(ata(owner, mint));
    return BigInt(b.value.amount);
  } catch {
    return 0n;
  }
}

export async function buildTx(ixs: TransactionInstruction[], payer: PublicKey) {
  const { blockhash, lastValidBlockHeight } = await conn.getLatestBlockhash("confirmed");
  const msg = new TransactionMessage({ payerKey: payer, recentBlockhash: blockhash, instructions: ixs }).compileToV0Message();
  return { tx: new VersionedTransaction(msg), lastValidBlockHeight };
}

export async function waitFor(sig: string, timeoutMs = 45_000) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    const { value } = await conn.getSignatureStatuses([sig]);
    const st = value[0];
    if (st?.err) throw new Error(`Transaction failed: ${JSON.stringify(st.err)}`);
    if (st && (st.confirmationStatus === "confirmed" || st.confirmationStatus === "finalized")) return;
    await new Promise((r) => setTimeout(r, 900));
  }
  throw new Error("Transaction was not confirmed in time");
}

/* Orders are stateless: the server signs what it built, and checks it again on submit. */
function secret() {
  const s = process.env.ORDER_SIGNING_SECRET;
  if (s) return s;
  const t = getTreasury();
  return t ? createHash("sha256").update(t.secretKey).digest("hex") : "";
}

export interface Order {
  shopId: string;
  owner: string;
  amount: string; // base units
  msgHash: string;
  exp: number;
}

export const hashMessage = (tx: VersionedTransaction) => createHash("sha256").update(tx.message.serialize()).digest("hex");

export function signOrder(o: Order) {
  const body = Buffer.from(JSON.stringify(o)).toString("base64url");
  const mac = createHmac("sha256", secret()).update(body).digest("base64url");
  return `${body}.${mac}`;
}

export function readOrder(token: string): Order | null {
  const [body, mac] = token.split(".");
  if (!body || !mac) return null;
  const want = createHmac("sha256", secret()).update(body).digest();
  const got = Buffer.from(mac, "base64url");
  if (got.length !== want.length || !timingSafeEqual(got, want)) return null;
  const o = JSON.parse(Buffer.from(body, "base64url").toString()) as Order;
  return o.exp > Date.now() ? o : null;
}

export function parseOwner(v: unknown) {
  try {
    return typeof v === "string" ? new PublicKey(v) : null;
  } catch {
    return null;
  }
}

export const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

/** Memos the game writes on chain. The chain is the ledger; the server keeps no database. */
export const FAUCET_MEMO = "castaway:faucet";
export const shopMemo = (shopId: string, day: string, nonce: string) => `castaway:shop:${shopId}:${day}:${nonce}`;
const SHOP_MEMO_RE = /castaway:shop:([a-z0-9_]+):(\d{4}-\d{2}-\d{2})/;

export interface Ledger {
  /** `${taskId}|${period}` -> signature */
  tasks: Record<string, string>;
  /** Signature of the starter faucet claim, if any. */
  faucet: string | null;
  /** Purchases per shop item today (UTC) and ever. */
  shopToday: Record<string, number>;
  shopEver: Record<string, number>;
}

/**
 * Everything a wallet has claimed or bought, read back from the memos on its RLO account.
 * Every faucet claim, task reward and purchase touches that account and carries a memo.
 */
export async function readLedger(owner: PublicKey, mint: PublicKey, today = new Date().toISOString().slice(0, 10)): Promise<Ledger> {
  const out: Ledger = { tasks: {}, faucet: null, shopToday: {}, shopEver: {} };
  const sigs = await conn.getSignaturesForAddress(ata(owner, mint), { limit: 1000 }, "confirmed");
  for (const s of sigs) {
    if (s.err || !s.memo) continue;
    const task = s.memo.match(CLAIM_MEMO_RE);
    if (task) out.tasks[`${task[1]}|${task[2]}`] ??= s.signature;
    if (s.memo.includes(FAUCET_MEMO)) out.faucet ??= s.signature;
    const shop = s.memo.match(SHOP_MEMO_RE);
    if (shop) {
      out.shopEver[shop[1]] = (out.shopEver[shop[1]] ?? 0) + 1;
      if (shop[2] === today) out.shopToday[shop[1]] = (out.shopToday[shop[1]] ?? 0) + 1;
    }
  }
  return out;
}

export const claimedTasks = async (owner: PublicKey, mint: PublicKey) => (await readLedger(owner, mint)).tasks;

/** How many more of a shop item this wallet may buy now. */
export function stockLeft(l: Ledger, item: { id: string; limit: { per: "day" | "ever"; n: number } }) {
  const used = (item.limit.per === "day" ? l.shopToday : l.shopEver)[item.id] ?? 0;
  return Math.max(0, item.limit.n - used);
}

/** Best-effort limiter for one server instance: `limit` hits per `windowMs` per key. */
const hits = new Map<string, number[]>();
export function rateLimited(key: string, limit: number, windowMs: number) {
  const now = Date.now();
  const list = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (list.length >= limit) return true;
  list.push(now);
  hits.set(key, list);
  if (hits.size > 5000) hits.clear();
  return false;
}

export const clientIp = (req: Request) => req.headers.get("x-forwarded-for")?.split(",")[0].trim() || req.headers.get("x-real-ip") || "local";
