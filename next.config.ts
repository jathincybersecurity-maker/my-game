import { networkInterfaces } from "node:os";
import type { NextConfig } from "next";

/** Lets phones on the same Wi-Fi open the development server. */
const lan = Object.values(networkInterfaces()).flat().flatMap((a) => (a && a.family === "IPv4" && !a.internal ? [a.address] : []));

const config: NextConfig = {
  allowedDevOrigins: lan,
  poweredByHeader: false,
  devIndicators: false,
  turbopack: { root: import.meta.dirname },
  headers: async () => [{
    source: "/:path*",
    headers: [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
    ],
  }],
};
export default config;
