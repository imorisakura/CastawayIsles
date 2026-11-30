import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Play Castaway Isles",
  description: "Survive four islands, build a boat and sail home.",
};

export default function PlayLayout({ children }: { children: React.ReactNode }) {
  return children;
}
