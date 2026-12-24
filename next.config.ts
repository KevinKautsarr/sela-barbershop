import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async headers() {
    // Token di URL adalah kunci nomor pelanggan; jangan ikut terkirim ke situs lain.
    return [{ source: "/t/:token*", headers: [{ key: "Referrer-Policy", value: "no-referrer" }] }];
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
