import type { Metadata, Viewport } from "next";
import "@fontsource-variable/pixelify-sans";
import "@fontsource-variable/inter";
import { WalletProvider } from "@/lib/wallet/WalletProvider";
import "./globals.css";

export const metadata: Metadata = {
  title: "Castaway Isles",
  description: "Survive four islands, build a boat and sail home. The trader takes RLO, a Solana devnet test token with no value.",
};

export const viewport: Viewport = {
  themeColor: "#14406b",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>
        <WalletProvider>{children}</WalletProvider>
      </body>
    </html>
  );
}
