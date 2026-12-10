import type { NextConfig } from "next";

// Security headers on every page. The site may only be framed by itself and
// Telegram (the Mini App runs inside Telegram Web); admin pages by nobody.
const base = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
];

const nextConfig: NextConfig = {
  // Server actions take uploads: news cover photos (max 3 MB) and collector receipt photos (max 6 MB).
  experimental: { serverActions: { bodySizeLimit: "8mb" } },
  poweredByHeader: false,
  // The chess engine (WASM) is loaded by path at run time: make sure it ships with the chess routes.
  outputFileTracingIncludes: {
    "/api/chess/*": ["./engine/**/*"],
    "/chess/*": ["./engine/**/*"],
    "/api/admin/chess-engine-check": ["./engine/**/*"],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [...base, { key: "Content-Security-Policy", value: "frame-ancestors 'self' https://web.telegram.org https://*.telegram.org" }],
      },
      {
        source: "/admin/:path*",
        headers: [...base, { key: "Content-Security-Policy", value: "frame-ancestors 'none'" }, { key: "X-Frame-Options", value: "DENY" }, { key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
    ];
  },
};

export default nextConfig;
