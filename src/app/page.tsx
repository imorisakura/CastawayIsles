import Link from "next/link";
import { FaucetCard } from "@/components/FaucetCard";
import { Diorama } from "@/components/landing/Diorama";
import { ActivityFeed, StatStrip, TokenCard } from "@/components/landing/Live";
import { Nav } from "@/components/landing/Nav";
import { IslandMap, Rlo, Sprite } from "@/components/ui";
import { BOATS, DIFFICULTY, FAUCET_RLO, FAUCET_SOL, GEM_REWARD, ISLANDS, SHOP, SKILLS, type NodeKind } from "@/game/data";
import { KIND_LABEL, TASKS, type TaskKind } from "@/game/tasks";

const STEPS = [
  { icon: "palm_0_0", title: "Gather", body: "Driftwood, stone, fiber and berries by hand. Palms need an axe, iron needs a pickaxe." },
  { icon: "item_stone_axe", title: "Craft", body: "Twist rope, then make tools, a fishing spear, a shovel and campfire kits." },
  { icon: "outrigger", title: "Sail", body: "A raft, a sailboat, then an iron outrigger. Each boat reaches a farther island." },
  { icon: "beacon_lit", title: "Escape", body: "Light the old beacon on Beacon Isle and a passing ship takes you home." },
];

const THREATS = [
  { icon: "crab_angry_0", title: "Crabs", body: "Harmless by day unless you hit them. After dark they hunt anyone on the beach. Fight back for crab meat." },
  { icon: "icon_rain", title: "Weather", body: "Rain slows thirst but drains energy. Storms keep every boat in harbour, then wash crates ashore." },
  { icon: "campfire_0", title: "Night", body: "Darkness falls fast. Every island has a hut to sleep in until dawn, or nap in by day. Campfires light the beach and cook your food." },
  { icon: "item_raw_fish", title: "Food", body: "Hunger, water and energy drain all the time. Raw food can make you sick. Cook it first." },
];

const nodeLabel: Record<NodeKind, [string, string]> = {
  palm: ["palm", "palms"],
  driftwood: ["driftwood", "driftwood"],
  bush: ["berry bush", "berry bushes"],
  rock: ["rock", "rocks"],
  ore: ["iron vein", "iron veins"],
  crate: ["wreck crate", "wreck crates"],
  spring: ["spring", "springs"],
  mushroom: ["mushroom patch", "mushroom patches"],
};

function Section({ id, tone, title, intro, children }: { id: string; tone: "sea" | "sand"; title: string; intro: string; children: React.ReactNode }) {
  return (
    <section id={id} className={`scroll-mt-16 px-4 py-16 sm:py-20 ${tone === "sand" ? "bg-sand text-ink" : "bg-deep text-cloth"}`}>
      <div className="mx-auto max-w-6xl">
        <h2 className={`text-3xl font-bold sm:text-4xl ${tone === "sea" ? "[text-shadow:3px_3px_0_var(--color-ink)]" : ""}`}>{title}</h2>
        <p className={`mt-2 max-w-2xl text-lg ${tone === "sand" ? "text-bark" : "text-foam"}`}>{intro}</p>
        <div className="mt-8">{children}</div>
      </div>
    </section>
  );
}

export default function Home() {
  const byKind = (k: TaskKind) => TASKS.filter((t) => t.kind === k);
  return (
    <div id="top" className="min-h-full bg-deep">
      <Nav />

      {/* Hero: the actual island, live */}
      <section className="relative h-[min(88vh,820px)] min-h-[520px] overflow-hidden">
        <Diorama className="absolute inset-0" />
        <div className="relative mx-auto flex h-full max-w-6xl items-end px-4 pb-10">
          <div className="plank max-w-xl p-5 pt-6 sm:p-6 sm:pt-7">
            <p className="cloth inline-block px-2 py-0.5 text-xs font-semibold">Survival on Solana devnet</p>
            <h1 className="mt-3 text-5xl leading-none font-bold text-cloth [text-shadow:3px_3px_0_var(--color-ink)] sm:text-6xl">Castaway Isles</h1>
            <p className="cloth mt-4 p-3 text-lg leading-snug">
              Wash up on Wreck Cay with nothing. Gather, craft and fend off the crabs, build a raft, then sail island to island until a ship sees your beacon.
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link href="/play" className="board board-sun text-lg">
                Play now
              </Link>
              <a href="#rewards" className="board board-cloth text-lg">
                Claim the starter faucet
              </a>
            </div>
            <p className="mt-4 text-sm font-semibold text-cloth [text-shadow:1px_1px_0_var(--color-ink)]">
              Free in the browser. Sign in with Google or a Solana wallet to trade and earn RLO, a devnet test token with no value.
            </p>
          </div>
        </div>
      </section>

      <div className="relative z-10 -mt-6 px-4">
        <StatStrip />
      </div>

      <Section id="play" tone="sea" title="How a run goes" intro="Every castaway starts the same way: a wet shirt, an empty pack and a beach full of wreckage.">
        <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((s) => (
            <li key={s.title} className="plank flex p-3 pt-4">
              <div className="cloth flex flex-1 flex-col p-3">
                <div className="grid h-32 place-items-center border-b-2 border-cloth-dark pb-2">
                  <Sprite name={s.icon} size={s.icon === "item_stone_axe" ? 64 : s.icon === "outrigger" ? 80 : s.icon === "beacon_lit" ? 68 : 80} />
                </div>
                <h3 className="mt-2 text-xl font-bold">{s.title}</h3>
                <p className="mt-1 text-sm leading-snug">{s.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </Section>

      <Section id="islands" tone="sand" title="Four islands" intro="Each one is generated from its own seed and needs a better boat than the last.">
        <ul className="grid gap-4 sm:grid-cols-2">
          {ISLANDS.map((d) => (
            <li key={d.id} className="plank p-3 pt-4">
              <div className="cloth flex flex-col gap-4 p-3 sm:flex-row">
                <IslandMap id={d.id} className="w-full border-2 border-bark sm:w-56" />
                <div className="min-w-0">
                  <h3 className="text-2xl font-bold">{d.name}</h3>
                  <p className="text-sm leading-snug">{d.blurb}</p>
                  <p className="mt-2 inline-block border-2 border-bark bg-sand px-2 py-0.5 text-xs font-semibold">{d.needsBoat ? `Needs: ${BOATS[d.needsBoat]}` : "Where you wash up"}</p>
                  {d.mountain && <p className="mt-2 text-sm font-semibold">A mountain rises inland. Its cave keeps a secret.</p>}
                  <p className="mt-2 text-xs leading-relaxed">
                    {(Object.entries(d.nodes) as [NodeKind, number][]).map(([k, n]) => `${n} ${nodeLabel[k][n === 1 ? 0 : 1]}`).join(", ")}, {d.crabs} crabs, {d.fish} fish, a hut you can walk into, a cave to explore and one buried sea chest.
                  </p>
                </div>
              </div>
            </li>
          ))}
        </ul>
      </Section>

      <Section id="survive" tone="sea" title="Staying alive" intro="Normal difficulty: the islands are fair, but they do not wait for you.">
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {THREATS.map((t) => (
            <li key={t.title} className="plank flex p-3 pt-4">
              <div className="cloth flex-1 p-3">
                <div className="flex items-center gap-3">
                  <span className="grid size-16 place-items-center border-2 border-cloth-dark bg-sand-light">
                    <Sprite name={t.icon} size={t.icon === "icon_rain" ? 36 : t.icon === "crab_angry_0" ? 42 : 48} />
                  </span>
                  <h3 className="text-xl font-bold">{t.title}</h3>
                </div>
                <p className="mt-3 text-sm leading-snug">{t.body}</p>
              </div>
            </li>
          ))}
        </ul>
        <div className="plank mt-4 p-4 pt-5">
          <h3 className="text-xl font-bold text-cloth [text-shadow:2px_2px_0_var(--color-ink)]">Skills grow as you play</h3>
          <ul className="mt-2 grid gap-2 sm:grid-cols-3">
            {Object.values(SKILLS).map((s) => (
              <li key={s.label} className="cloth p-3 text-sm">
                <span className="font-bold">{s.label}</span>: up to {Math.round(s.per * 4 * 100)}% {s.perk} at level 5.
              </li>
            ))}
          </ul>
        </div>
      </Section>

      <Section id="market" tone="sand" title="Marlo's floating market" intro={`Marlo moors at every dock. ${DIFFICULTY} difficulty prices; stock is per wallet and checked on chain from purchase memos.`}>
        <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
          <div className="plank grid place-items-center p-4 pt-5">
            <Sprite name="trader" size={192} className="drop-shadow-[4px_4px_0_var(--color-ink)]" />
            <p className="cloth mt-3 p-2 text-center text-sm">Walk to the end of the dock, face the boat and press E.</p>
          </div>
          <ul className="grid gap-2 sm:grid-cols-2">
            {SHOP.map((s) => (
              <li key={s.id} className="cloth flex items-center gap-3 p-3 shadow-[3px_3px_0_var(--color-ink)]">
                <span className="grid size-12 shrink-0 place-items-center border-2 border-cloth-dark bg-sand-light">
                  <Sprite name={`item_${s.item}`} size={32} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-bold">{s.label}</span>
                  <span className="block text-xs leading-snug">{s.desc}</span>
                  <span className="block text-xs">{s.limit.per === "day" ? `${s.limit.n} a day` : `${s.limit.n} per wallet`}</span>
                </span>
                <Rlo amount={s.price} className="font-bold" />
              </li>
            ))}
          </ul>
        </div>
      </Section>

      <Section id="rewards" tone="sea" title="Rewards" intro="Paid in RLO from the game pool. The server keeps its own reward table, and every claim leaves a memo on chain so nothing is paid twice.">
        <div id="faucet" className="plank p-4 pt-5">
          <h3 className="mb-3 text-xl font-bold text-cloth [text-shadow:2px_2px_0_var(--color-ink)]">
            Starter faucet: {FAUCET_SOL} devnet SOL and {FAUCET_RLO} RLO, once per wallet
          </h3>
          <FaucetCard />
        </div>
        <div className="plank mt-4 p-4 pt-5">
          <div className="cloth flex flex-col items-center gap-4 p-4 sm:flex-row">
            <Sprite name="gem_0" size={70} />
            <div className="flex-1">
              <h3 className="text-2xl">Hidden gems</h3>
              <p className="mt-1">
                Every island has a cave: under the mountains on Wreck Cay and Palm Atoll, inside a rock outcrop on Iron Reef and Beacon Isle. Walk in with E, light your way past crystals and bats, and find the gem in the deepest corner. It only glints when you are close. Each is worth{" "}
                <strong>{GEM_REWARD.toLocaleString("en-US")} RLO</strong>, once per wallet.
              </p>
            </div>
            <Rlo amount={`${(GEM_REWARD * 4).toLocaleString("en-US")} total`} className="text-lg font-bold" />
          </div>
        </div>
        <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {(["daily", "weekly", "once", "survivor"] as TaskKind[]).map((k) => (
            <li key={k} className="plank p-4 pt-5">
              <h3 className="text-xl font-bold text-cloth [text-shadow:2px_2px_0_var(--color-ink)]">{KIND_LABEL[k]}</h3>
              <p className="text-xs font-semibold text-cloth [text-shadow:1px_1px_0_var(--color-ink)]">{k === "daily" ? "Resets 00:00 UTC" : k === "weekly" ? "Resets Monday 00:00 UTC" : "One claim per wallet"}</p>
              <ul className="cloth mt-2 divide-y-2 divide-cloth-dark text-sm">
                {byKind(k).map((t) => (
                  <li key={t.id} className="flex items-center justify-between gap-2 px-2 py-1.5">
                    <span className="min-w-0">{t.desc}</span>
                    <Rlo amount={t.reward} className="shrink-0 font-semibold" />
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </Section>

      <Section id="token" tone="sand" title="RLO on Solana devnet" intro="Everything you earn or spend in Castaway Isles is a real transaction on devnet you can inspect, with test tokens that have no value.">
        <div className="grid gap-4 lg:grid-cols-2">
          <TokenCard />
          <ActivityFeed />
        </div>
      </Section>

      <footer className="border-t-4 border-bark-deep bg-bark px-4 py-8 text-cloth">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 text-sm">
          <p className="flex items-center gap-2">
            <Sprite name="coin" size={18} />
            Castaway Isles. RLO lives on Solana devnet only and has no monetary value.
          </p>
          <div className="flex gap-3">
            <a className="underline underline-offset-2" href="https://github.com/imorisakura/CastawayIsles" target="_blank" rel="noopener noreferrer">
              Source on GitHub
            </a>
            <Link className="underline underline-offset-2" href="/play">
              Play now
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
