import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone", // required for Docker runner stage (produces .next/standalone/server.js)
  compress: true,
  poweredByHeader: false,
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "*.supabase.co",
      },
      {
        protocol: "https",
        hostname: "images.unsplash.com",
      },
    ],
  },
  async headers() {
    return [
      {
        source: "/api/(auth|orders|payments|admin|uploads)(.*)",
        headers: [
          {
            key: "Cache-Control",
            value: "no-store, no-cache, must-revalidate, private",
          },
        ],
      },
      {
        source: "/(images|media)/(.*)",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=2592000, stale-while-revalidate=86400",
          },
        ],
      },
    ];
  },
  async rewrites() {
    const backendUrl = process.env.BACKEND_API_URL || "http://localhost:5001";
    return [
      {
        source: "/api/appointments",
        destination: `${backendUrl}/api/appointments`,
      },
      {
        source: "/api/payments/create",
        destination: `${backendUrl}/api/payments/create`,
      },
      {
        source: "/api/payments/verify",
        destination: `${backendUrl}/api/payments/verify`,
      },
    ];
  },
  experimental: {
    staleTimes: {
      dynamic: 60,
      static: 180,
    },
  },
  webpack: (config) => {
    config.infrastructureLogging = {
      level: "error",
    };
    return config;
  },
};

import withBundleAnalyzer from "@next/bundle-analyzer";

export default withBundleAnalyzer({
  enabled: process.env.ANALYZE === "true",
})(nextConfig);
