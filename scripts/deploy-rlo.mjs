/**
 * Deploys RLO, the Castaway Isles devnet test token (Token-2022 with on-chain metadata).
 *   node scripts/deploy-rlo.mjs
 * Creates (or reuses) a devnet-only treasury keypair in .secrets/treasury.json, airdrops devnet SOL,
 * creates the mint, mints the supply to the treasury and prints the env lines to set.
 * RLO has no value. Never use this keypair on mainnet.
 */
import fs from "node:fs";
import path from "node:path";
import {
  Connection, Keypair, LAMPORTS_PER_SOL, SystemProgram, Transaction, clusterApiUrl,
} from "@solana/web3.js";
import {
  ExtensionType, TOKEN_2022_PROGRAM_ID, TYPE_SIZE, LENGTH_SIZE, getMintLen,
  createInitializeMetadataPointerInstruction, createInitializeMintInstruction,
  getAssociatedTokenAddressSync, createAssociatedTokenAccountIdempotentInstruction, createMintToCheckedInstruction,
} from "@solana/spl-token";
import { createInitializeInstruction, createUpdateFieldInstruction, pack } from "@solana/spl-token-metadata";
import bs58 from "bs58";

const RPC = process.env.SOLANA_RPC_URL || clusterApiUrl("devnet");
const DECIMALS = 6;
const SUPPLY = 10_000_000n;
const URI = process.env.RLO_METADATA_URI || "";
const dir = path.resolve(".secrets");
fs.mkdirSync(dir, { recursive: true });

const conn = new Connection(RPC, "confirmed");

/** Confirms by polling over HTTP (no WebSocket subscription needed). */
async function waitFor(sig, label) {
  for (let i = 0; i < 60; i++) {
    const { value } = await conn.getSignatureStatuses([sig]);
    const st = value[0];
    if (st?.err) throw new Error(`${label} failed: ${JSON.stringify(st.err)}`);
    if (st && (st.confirmationStatus === "confirmed" || st.confirmationStatus === "finalized")) return sig;
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error(`${label} not confirmed after 60 s: ${sig}`);
}
const genesis = await conn.getGenesisHash();
if (genesis !== "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG") {
  throw new Error(`Refusing to run: ${RPC} is not Solana devnet (genesis ${genesis}).`);
}

const treasuryFile = path.join(dir, "treasury.json");
const treasury = fs.existsSync(treasuryFile)
  ? Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(treasuryFile, "utf8"))))
  : Keypair.generate();
if (!fs.existsSync(treasuryFile)) fs.writeFileSync(treasuryFile, JSON.stringify(Array.from(treasury.secretKey)), { mode: 0o600 });
console.log("Treasury:", treasury.publicKey.toBase58());

let balance = await conn.getBalance(treasury.publicKey);
if (balance < 0.5 * LAMPORTS_PER_SOL) {
  console.log("Requesting a devnet airdrop…");
  try {
    const sig = await conn.requestAirdrop(treasury.publicKey, 1 * LAMPORTS_PER_SOL);
    await waitFor(sig, "Airdrop");
  } catch (e) {
    console.error(`Airdrop failed (${e.message}). Fund ${treasury.publicKey.toBase58()} at https://faucet.solana.com and run again.`);
    process.exit(1);
  }
  balance = await conn.getBalance(treasury.publicKey);
}
console.log("Treasury SOL:", balance / LAMPORTS_PER_SOL);

const mintFile = path.join(dir, "rlo-mint.json");
if (fs.existsSync(mintFile)) {
  const { mint } = JSON.parse(fs.readFileSync(mintFile, "utf8"));
  console.log("RLO already deployed:", mint);
  printEnv(mint);
  process.exit(0);
}

const mint = Keypair.generate();
const metadata = {
  mint: mint.publicKey,
  name: "RLO Devnet Test Coin",
  symbol: "RLO",
  uri: URI,
  updateAuthority: treasury.publicKey,
  additionalMetadata: [["note", "Castaway Isles devnet test token. No monetary value."]],
};
const mintLen = getMintLen([ExtensionType.MetadataPointer]);
const metaLen = TYPE_SIZE + LENGTH_SIZE + pack(metadata).length;
const lamports = await conn.getMinimumBalanceForRentExemption(mintLen + metaLen);
const ata = getAssociatedTokenAddressSync(mint.publicKey, treasury.publicKey, false, TOKEN_2022_PROGRAM_ID);

const tx = new Transaction().add(
  SystemProgram.createAccount({ fromPubkey: treasury.publicKey, newAccountPubkey: mint.publicKey, space: mintLen, lamports, programId: TOKEN_2022_PROGRAM_ID }),
  createInitializeMetadataPointerInstruction(mint.publicKey, treasury.publicKey, mint.publicKey, TOKEN_2022_PROGRAM_ID),
  createInitializeMintInstruction(mint.publicKey, DECIMALS, treasury.publicKey, null, TOKEN_2022_PROGRAM_ID),
  createInitializeInstruction({
    programId: TOKEN_2022_PROGRAM_ID, metadata: mint.publicKey, updateAuthority: treasury.publicKey, mint: mint.publicKey,
    mintAuthority: treasury.publicKey, name: metadata.name, symbol: metadata.symbol, uri: metadata.uri,
  }),
  createUpdateFieldInstruction({ programId: TOKEN_2022_PROGRAM_ID, metadata: mint.publicKey, updateAuthority: treasury.publicKey, field: "note", value: metadata.additionalMetadata[0][1] }),
  createAssociatedTokenAccountIdempotentInstruction(treasury.publicKey, ata, treasury.publicKey, mint.publicKey, TOKEN_2022_PROGRAM_ID),
  createMintToCheckedInstruction(mint.publicKey, ata, treasury.publicKey, SUPPLY * 10n ** BigInt(DECIMALS), DECIMALS, [], TOKEN_2022_PROGRAM_ID),
);
tx.feePayer = treasury.publicKey;
tx.recentBlockhash = (await conn.getLatestBlockhash("confirmed")).blockhash;
tx.sign(treasury, mint);
const sig = await waitFor(await conn.sendRawTransaction(tx.serialize()), "Deploy");
fs.writeFileSync(mintFile, JSON.stringify({ mint: mint.publicKey.toBase58(), signature: sig }, null, 2));
console.log("Deployed RLO:", mint.publicKey.toBase58());
console.log(`Explorer: https://explorer.solana.com/address/${mint.publicKey.toBase58()}?cluster=devnet`);
printEnv(mint.publicKey.toBase58());

function printEnv(mintAddress) {
  console.log("\nAdd to .env.local (and to Vercel → Settings → Environment Variables):");
  console.log(`NEXT_PUBLIC_RLO_MINT=${mintAddress}`);
  console.log(`NEXT_PUBLIC_SOLANA_RPC_URL=${RPC}`);
  console.log("TREASURY_SECRET_KEY=<base58 secret, printed by: node scripts/print-treasury-key.mjs>  # server-only, never NEXT_PUBLIC_");
  console.log("ORDER_SIGNING_SECRET=<any long random string>  # server-only");
}
void bs58;
