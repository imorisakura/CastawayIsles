/** Prints the devnet treasury secret as base58 for TREASURY_SECRET_KEY. Run it on your own machine only. */
import fs from "node:fs";
import bs58 from "bs58";
const key = JSON.parse(fs.readFileSync(".secrets/treasury.json", "utf8"));
console.log(bs58.encode(Uint8Array.from(key)));
