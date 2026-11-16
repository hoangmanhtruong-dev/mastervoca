import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: 'export',
  // /privacy -> out/privacy/index.html: chạy được cả khi host tĩnh và trong Tauri
  trailingSlash: true,
  images: {
    unoptimized: true,
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
