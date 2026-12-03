# Castaway Isles

**Play now: [castawayland.vercel.app](https://castawayland.vercel.app)** (game at [/play](https://castawayland.vercel.app/play)). Runs on Solana devnet; RLO is a test token with no value.

A 2D pixel survival game. You wash up on Wreck Cay with nothing. Gather driftwood, fiber and stone, craft an axe and a raft, fend off the crabs, then sail island to island, upgrading to a sailboat and an outrigger, until you can light the beacon on Beacon Isle and get rescued.

- `/` is the dApp: a live diorama of the island, on-chain stats and activity from the game pool, the islands, the market, rewards, the starter faucet and the RLO token.
- `/play` is the game.

Marlo the trader sells supplies for **RLO**, a Token-2022 test token on **Solana devnet**. RLO has no monetary value.

## Play

| Key | Action |
| --- | --- |
| WASD / arrows | Move |
| E / Space | Gather, drink, strike a crab, spear a fish, dig, talk to Marlo, use the dock, rest at a campfire or in the hut |
| F | Build a campfire (needs a campfire kit) |
| I / Tab | Pack |
| C | Craft |
| M | Sea chart (sail from the dock) |
| T | Tasks and rewards |
| Esc | Close panel |

On a phone, a stick and Act and Fire buttons replace the keys.

Progress: stone axe, then raft to Palm Atoll, sail and sailboat to Iron Reef, pickaxe for iron, outrigger to Beacon Isle, light the beacon.

What tries to stop you (Normal difficulty):

- **Hunger, water and energy** drain all the time. Raw fish and crab meat can make you sick (40% and 35%); cook them beside a campfire.
- **Crabs** wander the beaches. By day they only fight back; after dark they hunt. Strike them (a spear or an axe hits twice as hard) for crab meat.
- **Weather** is rolled each dawn: rain halves thirst but tires you, storms keep every boat in harbour and wash two crates ashore when they pass.
- **Nights** are dark. Campfires, the lit beacon, hut windows and Marlo's lantern push the dark back.

Wreck Cay and Palm Atoll each have a **mountain**: steep rock with a cave at its foot and one switchback **trail** to the summit, marked by a signpost at the bottom and a cairn at the top. Take in the view from the summit for the Summit climber task.

**Caves and rooms**: every island has a cave you can walk into with E (under the mountain on Wreck Cay and Palm Atoll, inside a rock outcrop on Iron Reef and Beacon Isle). Caves are dark and grown from each island's seed: crystals and glowing mushrooms light them, bats circle, there is stone and iron to break, mushrooms to pick and an old chest to open once per run. The hut is a room too: walk in, sleep in the bed or nap. Walk back out through the doorway to return.

**Hidden gems**: one per island, in the deepest corner of its cave. A gem only glints when you are within a few tiles. Picking it up lets you claim **1000 RLO** (devnet test token) once per wallet, from the gem card or the Tasks panel.

Every island has a **hut** a short walk from the dock, joined to the spring by a worn path. In the evening or at night, sleep there until morning (energy full, health +30); by day, nap for two hours (energy +45). Your eyes close, the night passes in the dark, and you wake up in daylight. Sleeping by a campfire works the same way.

Also on every island: fish in the shallows (fishing spear), one buried sea chest (shovel), and three skills that level up as you play (Foraging, Survival, Seafaring), each with a perk.

## Tools in hand

The castaway holds the tool for the job: an axe for palms (steel if you have it), a pickaxe for rock and ore, the fishing spear for fish and crabs, the shovel for digging. Axes and pickaxes swing with a wind-up and a fast strike, the spear thrusts, and the last tool used is carried while you walk.

## Graphics settings

Open **Settings** from the HUD or the title menu:

| Preset | What it does |
| --- | --- |
| Low | Renders at half resolution, no cloud or cast shadows, no wind sway or wildlife extras, fewer particles |
| Normal | Full resolution with every effect (default) |
| HD | Renders at your screen's pixel density, up to 2x |
| Ultra HD | Up to 3x pixel density, fastest water, densest rain and particles |

Frame rate can be capped at **60 or 120 FPS** (120 needs a 120 Hz screen), with an optional FPS counter. Changes apply immediately and are remembered in the browser.

## Music and sound

Everything you hear is synthesized live in the browser (Web Audio), no audio files. Music follows the mood: a bright marimba tune by day, soft pads at night, a tense pulse in storms, a droning echo in caves, a warm pluck in the hut and a shanty at sea. Under it: waves, birds, crickets, rain, wind and cave drips. Effects cover footsteps on sand, grass, wood and stone, chopping, mining, splashes, crabs, crafting, eating, coins, gems, doors, chests, sleep and waking, level-ups and thunder. **Music** and **Sound** switches sit in the HUD and on the title menu, and are remembered in the browser. Audio starts on your first click or key press.

## Tasks and rewards

Open Tasks with T. Every reward is paid in devnet RLO from the game pool.

| Type | Resets | Examples |
| --- | --- | --- |
| Daily | 00:00 UTC | Gather 25 wood, eat or drink 6 times, craft 3 items, sleep by a campfire |
| Weekly | Monday 00:00 UTC | Gather 300 materials, make 6 crossings, live 7 in-game days, build 5 campfires |
| Once | never, once per wallet | First stone axe, first campfire, raft, first purchase, reach each island |
| Survivor | never, once per wallet | Survive to day 3, 7, 15 and 30 in one run, get rescued |

The task table lives in `src/game/tasks.ts`. The server pays the amount from its own copy of that table and works out the period from its own clock. Each payout carries the memo `castaway:task:<id>:<period>`; before paying, the server reads the memos on the player's RLO account, so the chain is the claim ledger and no database is needed. Progress is played in the browser, so rewards are devnet test rewards, not proof of play. Claims and the faucet are rate limited per connection.

## Run locally

```bash
npm install --legacy-peer-deps
cp .env.example .env.local
npm run dev
```

The game plays without any wallet or token. The RLO shop needs the steps below.

## Deploy RLO on devnet

Current deployment: RLO mint [`Hgv13VEazkjhyQJkSTcvFcxF4n8JsabQCk9LxNEiUHDu`](https://explorer.solana.com/address/Hgv13VEazkjhyQJkSTcvFcxF4n8JsabQCk9LxNEiUHDu?cluster=devnet), pool [`2nVcSLA44NPPXG79REW9FG2H8ce8bePe4fMpn9pQTiEi`](https://explorer.solana.com/address/2nVcSLA44NPPXG79REW9FG2H8ce8bePe4fMpn9pQTiEi?cluster=devnet).

To deploy your own:

1. Put the pool wallet in `.secrets/treasury.json` (gitignored, JSON byte array), or run the deploy script once to create a new one. The script prints the pool address.
   ```bash
   node scripts/deploy-rlo.mjs
   ```
2. Fund that address with devnet SOL at https://faucet.solana.com (the public RPC airdrop is often closed).
3. Run the script again. It mints `RLO Devnet Test Coin` (Token-2022 with on-chain metadata, 6 decimals, 10,000,000 supply to the treasury) and writes `.secrets/rlo-mint.json`.
4. Put the printed `NEXT_PUBLIC_RLO_MINT` into `.env.local` and Vercel.

The treasury is the game pool. It pays every transaction fee, pays task rewards and the starter faucet, and receives shop payments. Keep it topped up with devnet SOL: every faucet claim sends 0.1 SOL.

## Starter faucet

Each wallet can claim once, ever: **0.1 devnet SOL and 10 RLO** in one transaction from the pool (Tasks panel, the shop, or the "Starter faucet ready" button on the wallet chip). The payout carries the memo `castaway:faucet` on the player's RLO account; the server reads it back before paying, so a wallet that has claimed is refused for good. Claims are also limited to 3 an hour per connection.

## Marlo's shop (Normal difficulty)

Prices and stock are tuned so supplies save time and lives without skipping the main path. Stock is per wallet and checked by the server from the purchase memos (`castaway:shop:<item>:<UTC day>:<nonce>`).

| Item | Price | Stock |
| --- | --- | --- |
| Ration pack | 6 RLO | 3 a day |
| Water flask | 4 RLO | 3 a day |
| Rope x2 | 6 RLO | 3 a day |
| Campfire kit | 8 RLO | 2 a day |
| Sailcloth x3 | 18 RLO | 1 a day |
| Iron ore x2 | 24 RLO | 2 a day |
| Compass (halves crossing costs) | 25 RLO | 1 per wallet |
| Steel axe | 45 RLO | 1 per wallet |

## Environment

| Name | Where | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_RLO_MINT` | public | RLO mint address |
| `NEXT_PUBLIC_SOLANA_RPC_URL` | public, optional | Devnet RPC, defaults to `https://api.devnet.solana.com` |
| `NEXT_PUBLIC_PRIVY_APP_ID` | public, optional | Enables Google and Solana wallet sign-in |
| `TREASURY_SECRET_KEY` | **server only** | Devnet pool wallet secret (base58 or JSON array) |
| `ORDER_SIGNING_SECRET` | **server only**, optional | HMAC secret for shop orders |

To copy the treasury secret into Vercel, run `node scripts/print-treasury-key.mjs` on your own machine and paste it straight into the Vercel dashboard. Never commit it or share it.

## Wallets

Without a Privy app ID, the game lists every Solana wallet installed in the browser through Wallet Standard (Phantom, Solflare, Backpack and others) and connects to the one you pick; on a phone it offers to open the page inside Phantom or Solflare. A devnet test wallet kept in the browser is offered as a no-install option. Wallets only sign; the server sends every transaction and pays its fee. Set your wallet to devnet so it shows your RLO (Phantom: Settings, Developer settings, Testnet mode, Solana Devnet).

## Privy setup

In the Privy dashboard: enable **Google** and **Wallet** login, set wallet chain to **Solana**, turn on embedded Solana wallets for users without a wallet, and add your local and Vercel URLs to allowed origins.

Without `NEXT_PUBLIC_PRIVY_APP_ID` the game falls back to a devnet test wallet kept in this browser, clearly labeled as such.

## Security model

- **Keys**: the pool key lives only in the server env (`TREASURY_SECRET_KEY`, never `NEXT_PUBLIC_`); `src/lib/solana/server.ts` imports `server-only` so it can never be bundled for the browser. Wallets only sign in the browser; the server builds and sends every transaction.
- **Once-only payouts** (faucet, tasks, hidden gems) are enforced on chain: each payout creates a lock account derived from the pool and the claim (`claimLock`) in the same transaction, so a repeat or a race across server instances fails as a whole.
- **Ledger reads** only count memos from transactions the pool paid for, so nobody can block a wallet by sending it fake memos.
- **Purchases** are built and pre-signed by the server, bound to an HMAC order token and the message hash; anything else is rejected before sending.
- **Limits**: per-connection rate limits use Vercel's own client IP headers; the faucet stops before the pool's SOL falls under a 2 SOL reserve kept for game fees; read endpoints are rate limited and cached; request bodies are capped at 4 KB.
- **Headers**: no framing (clickjacking), `nosniff`, a strict referrer policy and HSTS.
- **Known limits**: progress is played in the browser, so the server cannot prove a task or a gem was really earned; anyone can make new wallets. Rewards are devnet test tokens with no value, and the reserve keeps the game running if someone farms them.

## Stack

Next.js 16, React 19, Phaser 3, Zustand, Tailwind 4, `@solana/web3.js`, `@solana/spl-token` (Token-2022), Privy. All art is procedural pixel art drawn from code.
