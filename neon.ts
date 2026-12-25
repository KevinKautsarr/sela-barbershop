import { defineConfig } from "@neon/config/v1";

export default defineConfig({
  // Login staf diurus aplikasi (Better Auth), supaya sama persis di lokal, CI, dan produksi.
  auth: false,
  branch: (branch) => {
    if (branch.isDefault) {
      // Jatah gratis 100 CU-jam sebulan: TV yang menyala 11 jam sehari butuh sekitar 82 pada 0,25 CU.
      return { postgres: { computeSettings: { autoscalingLimitMinCu: 0.25, autoscalingLimitMaxCu: 0.25 } } };
    }
    return branch.exists ? {} : { ttl: "7d" };
  },
});
