import type { NextConfig } from "next";

/**
 * Proxy API lewat domain frontend sendiri (mis. https://moni-tor.vercel.app/api/v1/* → backend Railway).
 * Cookie refresh token jadi milik domain frontend (first-party), jadi tidak diblokir browser sebagai cookie pihak
 * ketiga (Safari/iOS, Chrome incognito). Aktif kalau API_PROXY_TARGET diisi; pasangkan dengan
 * NEXT_PUBLIC_API_URL=/api/v1. Lihat .env.example.
 */
const apiProxyTarget = process.env.API_PROXY_TARGET?.replace(/\/+$/, "");

const nextConfig: NextConfig = {
  /* config options here */
  // Build Docker (frontend/Dockerfile, deploy di EC2) memakai output standalone: server.js minimal tanpa
  // node_modules penuh. Di Vercel variabel ini tidak diset, jadi build Vercel tidak berubah.
  output: process.env.NEXT_OUTPUT === "standalone" ? "standalone" : undefined,
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async rewrites() {
    return apiProxyTarget ? [{ source: "/api/v1/:path*", destination: `${apiProxyTarget}/:path*` }] : [];
  },
};

export default nextConfig;
