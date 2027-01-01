import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Chess Game Review",
  description:
    "Review any Chess.com game or PGN for free: accuracy, move grades, an evaluation graph, and better moves from Stockfish, all in your browser.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className={`${inter.className} min-h-screen bg-slate-100 text-slate-900`}>{children}</body>
    </html>
  );
}
