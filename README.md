# Castaway Isles

A 2D pixel survival game. You wash up on Wreck Cay with nothing. Gather driftwood, fiber and stone, craft an axe and a raft, then sail island to island, upgrading to a sailboat and an outrigger, until you can light the beacon on Beacon Isle and get rescued.

Marlo the trader sells supplies for **RLO**, a Token-2022 test token on **Solana devnet**. RLO has no monetary value.

## Play

| Key | Action |
| --- | --- |
| WASD / arrows | Move |
| E | Gather, drink, talk to Marlo, use the dock, rest at a campfire |
| F | Build a campfire (needs a campfire kit) |
| I / Tab | Pack |
| C | Craft |
| M | Sea chart (sail from the dock) |
| Esc | Close panel |

Progress: stone axe, then raft to Palm Atoll, sail and sailboat to Iron Reef, pickaxe for iron, outrigger to Beacon Isle, light the beacon. Watch food, water and energy. Nights are dark; campfires help.

## Run locally

```bash
npm install --legacy-peer-deps
cp .env.example .env.local
npm run dev
```

The game plays without any wallet or token. The RLO shop needs the steps below.

## Deploy RLO on devnet

1. Run the deploy script once. It creates a devnet treasury keypair in `.secrets/treasury.json` (gitignored) and prints its address.
   ```bash
   node scripts/deploy-rlo.mjs
   ```
2. Fund that address with devnet SOL at https://faucet.solana.com (the public RPC airdrop is often closed).
3. Run the script again. It mints `RLO Devnet Test Coin` (Token-2022 with on-chain metadata, 6 decimals, 10,000,000 supply to the treasury) and writes `.secrets/rlo-mint.json`.
4. Put the printed `NEXT_PUBLIC_RLO_MINT` into `.env.local` and Vercel.

The treasury pays every transaction fee, sends 200 RLO from the in-game faucet (only when a player holds under 50 RLO) and receives shop payments.

## Environment

| Name | Where | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_RLO_MINT` | public | RLO mint address |
| `NEXT_PUBLIC_SOLANA_RPC_URL` | public, optional | Devnet RPC, defaults to `https://api.devnet.solana.com` |
| `NEXT_PUBLIC_PRIVY_APP_ID` | public, optional | Enables Google and Solana wallet sign-in |
| `TREASURY_SECRET_KEY` | **server only** | Devnet treasury secret (base58 or JSON array) |
| `ORDER_SIGNING_SECRET` | **server only**, optional | HMAC secret for shop orders |

To copy the treasury secret into Vercel, run `node scripts/print-treasury-key.mjs` on your own machine and paste it straight into the Vercel dashboard. Never commit it or share it.

## Privy setup

In the Privy dashboard: enable **Google** and **Wallet** login, set wallet chain to **Solana**, turn on embedded Solana wallets for users without a wallet, and add your local and Vercel URLs to allowed origins.

Without `NEXT_PUBLIC_PRIVY_APP_ID` the game falls back to a devnet test wallet kept in this browser, clearly labeled as such.

## Stack

Next.js 16, React 19, Phaser 3, Zustand, Tailwind 4, `@solana/web3.js`, `@solana/spl-token` (Token-2022), Privy. All art is procedural pixel art drawn from code.
