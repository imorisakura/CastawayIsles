# Castaway Isles

2D top-down pixel survival GameFi. The player is stranded on Wreck Cay, gathers materials, crafts tools and boats, sails island to island (Wreck Cay, Palm Atoll, Iron Reef, Beacon Isle) and lights the beacon to be rescued. Supplies can be bought from Marlo the trader with RLO, a Token-2022 test token on Solana devnet. Name is always "Castaway Isles".

@AGENTS.md

## Rules
- Visual language is set by `DESIGN.md` (driftwood plank and rope UI, material colour ramps in `src/game/gfx/core.ts`, Pixelify Sans). Read it before any UI change. No smooth gradients, glass, blur glow, emoji, serif, em dashes.
- All art is procedural pixel art drawn in code: terrain per pixel from the island height field (`src/game/gfx/terrain.ts`), props, boats and characters from shapes (`src/game/gfx/sprites.ts`), new item icons (`src/game/gfx/icons.ts`) and the older 16x16 char-map icons (`src/game/items-art.ts`). `src/game/art.ts` caches everything (`prepareArt`, `islandArt`, `islandThumb`). No external image assets.
- `/` is the dApp landing (server component with client islands in `src/components/landing`), `/play` is the game. On-chain stats come from `/api/stats` (pool memos, cached 30 s).
- Islands are 84x62 tiles and painted asynchronously (`loadIsland` in `src/game/art.ts`); the island scene and the crossing wait for it. Each island has a hut (`island.hut`, solid footprint from `hutTiles`, door one tile below) used by `sleepHut` in the store.
- Game time uses the real frame delta (`game.loop.rawDelta`, capped 0.25 s) and movement is sub-stepped; Phaser's smoothed delta slows the game on slow devices.
- RLO is devnet only and has no monetary value. Every place that shows RLO says so. Never mainnet, never a price.
- Wallets: Privy (Google login with embedded Solana wallet, or an external Solana wallet) when `NEXT_PUBLIC_PRIVY_APP_ID` is set; otherwise `SolanaWallet` (`@solana/wallet-adapter-react`, Wallet Standard auto-detect) with the `WalletPicker` modal and a labeled in-browser devnet test wallet as fallback. Wallets only sign; the server sends. After any claim or purchase call `announceRlo()` so every balance refreshes. No seed phrase UI.
- Interiors: `src/game/interior.ts` (`getRoom("cave" | "hut", island)`, cellular-automata caves, gem at the farthest floor tile), painted by `src/game/gfx/rooms.ts`, played by `InteriorScene` (`src/game/interiorScene.ts`). Entering sets `store.inside` (not saved) and starts the scene; leaving sets `hud.returnTo` so the island scene puts the player at that doorway. Shared Phaser helpers live in `src/game/sceneKit.ts`. The summit flag carries the Rialo mark (`rialoMark` in `sprites.ts`).
- Held tools: `toolFor(target, inventory)` and `poseTool(...)` in `src/game/heldTool.ts`, tool sprites `tool_*` in `sprites.ts`; both scenes call it from `syncPlayer`.
- Graphics: `useSettings` (`castaway-settings`: quality, fps, showFps) and `currentProfile()` in `src/game/settings.ts`. Render scale is applied in `GameView` (Phaser `Scale.NONE` at css size x scale with `zoom: 1/scale`); use `viewZoom()` from `sceneKit`, never a fixed zoom. Effect flags are read every frame; render scale and FPS changes restart the canvas and restore the player via `hud.resume`.
- Audio: `src/game/audio.ts` (Web Audio, no files): `setMood(mood, weather)` each frame from scenes, `sfx(name)` at events, `unlockAudio()` on the first gesture (`AudioBoot`). Switches live in `useAudioPrefs` (`castaway-audio`) and `AudioToggles`.
- Sleep goes through `useHud.startSleep("hut" | "fire")`; `SleepOverlay` plays the eyelids and calls `sleepHut`/`rest` when the eyes are shut; the scene freezes the clock and input while `hud.sleep` is set.
- Mountains (`IslandDef.mountain`, `heightField().mount`, `T.Mountain` impassable, `T.Cave` walkable, `T.Trail` the switchback in `island.trail` from `island.trailhead` to `island.summit`) and hidden gems (`island.gem`, tasks `g_0`..`g_3` of kind `gem`, `GEM_REWARD` 1000 RLO each, once per wallet through `/api/tasks/claim`).
- Payouts must include `claimLock(pool, scope)`'s instruction (on-chain once-only); treat `lockTaken(e)` as already claimed. Ledger memos count only when `paidByPool`. Use `readJson`, `clientIp`, `rateLimited`, `cached`/`forget` from `server.ts` in routes; never return raw error messages.
- Text: Inter (`--font-body`) for reading text, Pixelify Sans only for h1-h3, `.font-pixel` and `.board` buttons.
- `TREASURY_SECRET_KEY` and `ORDER_SIGNING_SECRET` are server only (`src/lib/solana/server.ts`). Never `NEXT_PUBLIC_`, never in client code, never printed in logs or chat. `.secrets/` is gitignored.
- Shop flow: `/api/shop/order` builds a v0 transfer (buyer to treasury + memo, treasury pays fees, treasury partially signs, HMAC order token) and `/api/shop/submit` verifies the token, message hash and signers before sending. Confirmation polls `getSignatureStatuses` (no WebSockets).
- Starter faucet: once per wallet ever, 0.1 devnet SOL + 10 RLO (`FAUCET_SOL`, `FAUCET_RLO` in `src/game/data.ts`), refused when the `castaway:faucet` memo is already on the wallet's RLO account. Shop prices and per-wallet stock (`SHOP[].limit`) are tuned for Normal difficulty and enforced in `shop/order` and `shop/submit` from the purchase memos. `readLedger` in `src/lib/solana/server.ts` reads all of these.
- Tasks (`src/game/tasks.ts`): daily (00:00 UTC), weekly (Monday 00:00 UTC), once and survivor, paid in devnet RLO from the pool by `/api/tasks/claim`. The server uses its own reward table and clock, never amounts from the client, and checks the `castaway:task:<id>:<period>` memos on the player's RLO account (the claim ledger) before paying. Progress counters live in the store's `tally`, which survives new games.
- Game state lives in the Zustand store `src/game/store.ts` (persisted as `castaway-isles-save`); Phaser scenes in `src/game/scenes.ts` read and write it. Tuning numbers live in `src/game/data.ts`.
- All UI text is English and `<html lang="en">`.
- In this container Node needs `NODE_USE_ENV_PROXY=1` for outbound RPC, and npm needs `--legacy-peer-deps`.

## Layout
- `src/game` — data, world generation, store, Phaser scenes, art cache; `src/game/gfx` procedural art
- `src/components` — title/loading screen, HUD, touch controls, panels (pack, craft, chart, shop, tasks), end screen; `src/components/landing` the dApp landing
- `src/lib/solana` — config, server helpers, memo instruction
- `src/lib/wallet` — wallet context, Privy provider, Solana Wallet Standard provider and picker
- `src/app/api` — `rlo` status, `faucet`, `shop/order`, `shop/submit`, `tasks`, `tasks/claim`, `stats` routes
- `scripts` — `deploy-rlo.mjs` (mint RLO on devnet), `print-treasury-key.mjs`
