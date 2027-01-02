import type { Metadata, Viewport } from "next";
import { Nunito } from "next/font/google";
import { CANVAS, FIRST_PAINT } from "@/review/theme";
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

export const viewport: Viewport = { themeColor: CANVAS.dark, viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // The script below changes these attributes before React looks at them.
    <html lang="en" data-theme="dark" suppressHydrationWarning>
      <body className={`${nunito.className} min-h-dvh bg-canvas text-ink`}>
        <script dangerouslySetInnerHTML={{ __html: FIRST_PAINT }} />
        {children}
      </body>
    </html>
  );
}
