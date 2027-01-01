import type { NextConfig } from "next";

// Everything runs in the browser, so the build is plain static files in out/.
const nextConfig: NextConfig = { output: "export" };

export default nextConfig;
