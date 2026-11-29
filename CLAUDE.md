# Castaway Isles

2D top-down pixel survival GameFi. The player is stranded on Wreck Cay, gathers materials, crafts tools and boats, sails island to island (Wreck Cay, Palm Atoll, Iron Reef, Beacon Isle) and lights the beacon to be rescued. Supplies can be bought from Marlo the trader with RLO, a Token-2022 test token on Solana devnet. Name is always "Castaway Isles".

@AGENTS.md

## Rules
- Visual language is set by `DESIGN.md` (driftwood plank and rope UI, 16-colour palette in `src/game/art.ts`, Pixelify Sans). Read it before any UI change. No gradients outside the palette, glass, glow, emoji, serif, em dashes.
- All art is procedural pixel art painted from char maps in `src/game/art.ts` and `src/game/items-art.ts` (16 rows, equal widths, palette keys only). No external image assets.
- RLO is devnet only and has no monetary value. Every place that shows RLO says so. Never mainnet, never a price.
- Wallets: Privy (Google login with embedded Solana wallet, or an external Solana wallet) when `NEXT_PUBLIC_PRIVY_APP_ID` is set, otherwise the labeled in-browser devnet test wallet. No seed phrase UI.
- `TREASURY_SECRET_KEY` and `ORDER_SIGNING_SECRET` are server only (`src/lib/solana/server.ts`). Never `NEXT_PUBLIC_`, never in client code, never printed in logs or chat. `.secrets/` is gitignored.
- Shop flow: `/api/shop/order` builds a v0 transfer (buyer to treasury + memo, treasury pays fees, treasury partially signs, HMAC order token) and `/api/shop/submit` verifies the token, message hash and signers before sending. Confirmation polls `getSignatureStatuses` (no WebSockets).
- Starter faucet: once per wallet ever, 0.1 devnet SOL + 10 RLO (`FAUCET_SOL`, `FAUCET_RLO` in `src/game/data.ts`), refused when the `castaway:faucet` memo is already on the wallet's RLO account. Shop prices and per-wallet stock (`SHOP[].limit`) are tuned for Normal difficulty and enforced in `shop/order` and `shop/submit` from the purchase memos. `readLedger` in `src/lib/solana/server.ts` reads all of these.
- Tasks (`src/game/tasks.ts`): daily (00:00 UTC), weekly (Monday 00:00 UTC), once and survivor, paid in devnet RLO from the pool by `/api/tasks/claim`. The server uses its own reward table and clock, never amounts from the client, and checks the `castaway:task:<id>:<period>` memos on the player's RLO account (the claim ledger) before paying. Progress counters live in the store's `tally`, which survives new games.
- Game state lives in the Zustand store `src/game/store.ts` (persisted as `castaway-isles-save`); Phaser scenes in `src/game/scenes.ts` read and write it. Tuning numbers live in `src/game/data.ts`.
- All UI text is English and `<html lang="en">`.
- In this container Node needs `NODE_USE_ENV_PROXY=1` for outbound RPC, and npm needs `--legacy-peer-deps`.

## Layout
- `src/game` — data, art, world generation, store, Phaser scenes
- `src/components` — title/loading screen, HUD, panels (pack, craft, chart, shop), end screen
- `src/lib/solana` — config, server helpers, memo instruction
- `src/lib/wallet` — wallet context, Privy and burner providers
- `src/app/api` — `rlo` status, `faucet`, `shop/order`, `shop/submit`, `tasks`, `tasks/claim` routes
- `scripts` — `deploy-rlo.mjs` (mint RLO on devnet), `print-treasury-key.mjs`
