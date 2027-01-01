import type { Metadata, Viewport } from "next";
import { Nunito } from "next/font/google";
import "./globals.css";

const nunito = Nunito({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Chess Game Review",
  description:
    "Review any Chess.com game or PGN for free: accuracy, move grades, an evaluation graph, and better moves from Stockfish, all in your browser.",
};

export const viewport: Viewport = { themeColor: "#1b1f23", viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className={`${nunito.className} min-h-dvh bg-canvas text-white`}>{children}</body>
    </html>
  );
}
