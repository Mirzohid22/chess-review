import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";

// In development, `npm run stats` stands in for what nginx passes on when live.
const STATS = "http://127.0.0.1:3500";

export default function config(phase: string): NextConfig {
  if (phase === PHASE_DEVELOPMENT_SERVER) {
    return {
      rewrites: async () => [
        { source: "/api/event", destination: `${STATS}/api/event` },
        { source: "/admin/:path*", destination: `${STATS}/admin/:path*` },
      ],
    };
  }
  // The app itself runs in the browser, so the build is plain static files in out/.
  return { output: "export" };
}
