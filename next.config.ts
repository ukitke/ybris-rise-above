import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          {
            key: "Content-Security-Policy",
            value: "default-src * 'unsafe-inline' 'unsafe-eval' data: blob:; script-src * 'unsafe-inline' 'unsafe-eval'; connect-src * 'unsafe-inline'; img-src * data: blob: 'unsafe-inline'; frame-src *; style-src * 'unsafe-inline'; frame-ancestors 'self' https://*.discord.com https://discord.com https://*.discordapp.com https://discordapp.com;",
          },
          {
            key: "Access-Control-Allow-Origin",
            value: "*",
          },
        ],
      },
    ];
  },

  // Proxy WebSocket connections to PartyKit
  // This allows Discord Activities to connect via the Vercel domain
  async rewrites() {
    return [
      {
        source: '/parties/:path*',
        destination: 'https://ybris.ukitke.partykit.dev/parties/:path*',
      },
    ];
  },
};

export default nextConfig;
