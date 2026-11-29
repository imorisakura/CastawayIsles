import { PublicKey, TransactionInstruction } from "@solana/web3.js";

/** SPL Memo v2: tags each purchase so it is easy to find on the explorer. */
export const MEMO_PROGRAM = new PublicKey("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr");
export const MemoProgramIx = (text: string, signer: PublicKey) =>
  new TransactionInstruction({ programId: MEMO_PROGRAM, keys: [{ pubkey: signer, isSigner: true, isWritable: false }], data: Buffer.from(text, "utf8") });
