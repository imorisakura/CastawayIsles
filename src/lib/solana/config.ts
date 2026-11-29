/** Public chain config (safe in the browser). RLO is a Solana devnet test token with no value. */
export const RLO_MINT = process.env.NEXT_PUBLIC_RLO_MINT ?? "";
export const SOLANA_RPC_URL = process.env.NEXT_PUBLIC_SOLANA_RPC_URL ?? "https://api.devnet.solana.com";
export const CLUSTER = "devnet" as const;
export const explorerTx = (sig: string) => `https://explorer.solana.com/tx/${sig}?cluster=devnet`;
export const explorerAddress = (a: string) => `https://explorer.solana.com/address/${a}?cluster=devnet`;
export const shortAddress = (a: string | null | undefined) => (a ? `${a.slice(0, 4)}…${a.slice(-4)}` : "");
