/**
 * Server-only Solana helpers. The treasury key comes from TREASURY_SECRET_KEY (or, for local
 * development only, .secrets/treasury.json written by scripts/deploy-rlo.mjs) and never reaches the browser.
 * Confirmation polls over HTTP so it works without WebSockets (serverless, proxies).
 */
import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { Connection, Keypair, PublicKey, SystemProgram, TransactionMessage, VersionedTransaction, type TransactionInstruction } from "@solana/web3.js";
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
  const hits = sigs.filter((s) => !s.err && s.memo && s.memo.includes("castaway:"));
  // Anyone can send a transaction to a token account with any memo, so only count the ones the pool paid for.
  const pool = getTreasury();
  const ok = pool ? await paidByPool(hits.map((s) => s.signature), pool.publicKey) : new Set<string>();
  for (const s of hits) {
    if (!ok.has(s.signature)) continue;
    const memo = s.memo!;
    const task = memo.match(CLAIM_MEMO_RE);
    if (task) out.tasks[`${task[1]}|${task[2]}`] ??= s.signature;
    if (memo.includes(FAUCET_MEMO)) out.faucet ??= s.signature;
    const shop = memo.match(SHOP_MEMO_RE);
    if (shop) {
      out.shopEver[shop[1]] = (out.shopEver[shop[1]] ?? 0) + 1;
      if (shop[2] === today) out.shopToday[shop[1]] = (out.shopToday[shop[1]] ?? 0) + 1;
    }
  }
  return out;
}

const payerCache = new Map<string, boolean>();
/** Signatures (of those given) whose fee payer is the pool. Results are cached: history never changes. */
export async function paidByPool(signatures: string[], pool: PublicKey) {
  const need = signatures.filter((s) => !payerCache.has(s));
  for (let i = 0; i < need.length; i += 50) {
    const batch = need.slice(i, i + 50);
    const txs = await conn.getTransactions(batch, { maxSupportedTransactionVersion: 0, commitment: "confirmed" });
    txs.forEach((tx, j) => {
      if (!tx) return; // not visible yet: decide next time
      payerCache.set(batch[j], tx.transaction.message.staticAccountKeys[0].equals(pool));
    });
  }
  if (payerCache.size > 20_000) payerCache.clear();
  return new Set(signatures.filter((s) => payerCache.get(s)));
}

/**
 * On-chain once-only lock. Each payout creates a tiny system account at an address derived from
 * the pool and the claim scope, in the same transaction as the transfer. Solana refuses to create
 * an account that exists, so a second payout for the same scope fails as a whole, no matter how
 * many server instances race.
 */
let rent0: number | null = null;
export async function claimLock(pool: PublicKey, scope: string) {
  const seed = createHash("sha256").update(scope).digest("hex").slice(0, 32);
  const address = await PublicKey.createWithSeed(pool, seed, SystemProgram.programId);
  rent0 ??= await conn.getMinimumBalanceForRentExemption(0);
  const ix = SystemProgram.createAccountWithSeed({ fromPubkey: pool, basePubkey: pool, seed, newAccountPubkey: address, lamports: rent0, space: 0, programId: SystemProgram.programId });
  return { address, ix, used: async () => (await conn.getAccountInfo(address, "confirmed")) !== null };
}

/** True when a send failed because the claim already happened: its lock account exists, or the identical transaction was already processed. */
export const lockTaken = (e: unknown) => /already in use|AccountAlreadyInUse|custom program error: 0x0\b|already been processed/i.test(String((e as Error)?.message ?? e) + JSON.stringify((e as { logs?: unknown })?.logs ?? ""));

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

/**
 * The caller's IP for rate limits. Vercel sets x-vercel-forwarded-for and x-real-ip itself; a
 * client-supplied x-forwarded-for is only trusted as a last resort (local development).
 */
export const clientIp = (req: Request) =>
  req.headers.get("x-vercel-forwarded-for")?.split(",")[0].trim() ||
  req.headers.get("x-real-ip")?.trim() ||
  (process.env.VERCEL ? "unknown" : req.headers.get("x-forwarded-for")?.split(",")[0].trim()) ||
  "local";

/** Reads a small JSON body; anything over 4 KB or not JSON reads as empty. */
export async function readJson<T>(req: Request): Promise<Partial<T>> {
  const len = Number(req.headers.get("content-length") ?? 0);
  if (len > 4096) return {};
  const text = await req.text().catch(() => "");
  if (text.length > 4096) return {};
  try {
    const v = JSON.parse(text);
    return v && typeof v === "object" && !Array.isArray(v) ? (v as Partial<T>) : {};
  } catch {
    return {};
  }
}

/** Short in-memory cache for read endpoints, so repeated polling does not hammer the RPC. */
const memo = new Map<string, { at: number; v: Promise<unknown> }>();
export function cached<T>(key: string, ms: number, fn: () => Promise<T>): Promise<T> {
  const hit = memo.get(key);
  if (hit && Date.now() - hit.at < ms) return hit.v as Promise<T>;
  const v = fn();
  memo.set(key, { at: Date.now(), v });
  v.catch(() => memo.delete(key));
  if (memo.size > 5000) memo.clear();
  return v;
}

/** Drops cached reads for a wallet after something changed its balance or claims. */
export const forget = (owner: string) => {
  memo.delete(`rlo:${owner}`);
  memo.delete(`tasks:${owner}`);
};

/** SOL the pool keeps for transaction fees; the faucet never dips below it. */
export const POOL_SOL_RESERVE = 2;
