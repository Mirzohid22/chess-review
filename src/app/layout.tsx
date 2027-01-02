import type { Metadata, Viewport } from "next";
import { Nunito } from "next/font/google";
import "./globals.css";

const nunito = Nunito({ subsets: ["latin"] });

const title = "Free Chess Game Review";
const description =
  "Review any Chess.com or Lichess game, or a PGN, for free: accuracy, move grades, better moves from Stockfish, and a board to try your own ideas on.";

// The preview picture for shared links is opengraph-image.png in this folder.
export const metadata: Metadata = {
  metadataBase: new URL("https://chess.mirzohid.online"),
  title,
  description,
  alternates: { canonical: "/" },
  openGraph: { type: "website", url: "/", siteName: "Chess Game Review", title, description },
  twitter: { card: "summary_large_image", title, description },
};

export const viewport: Viewport = { themeColor: "#1b1f23", viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className={`${nunito.className} min-h-dvh bg-canvas text-white`}>{children}</body>
    </html>
  );
}
