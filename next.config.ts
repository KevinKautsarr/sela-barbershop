import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async headers() {
    // Token di URL adalah kunci nomor pelanggan; jangan ikut terkirim ke situs lain.
    // Situs demo berisi data contoh; jangan bersaing dengan situs utama di mesin pencari.
    const demo = process.env.DEMO_MODE === "1" ? [{ source: "/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex" }] }] : [];
    return [...demo, { source: "/t/:token*", headers: [{ key: "Referrer-Policy", value: "no-referrer" }] }];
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
