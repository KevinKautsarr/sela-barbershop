import { z } from "zod";

/** Terpisah dari env.server supaya aturannya bisa diuji tanpa env yang sebenarnya. */
export const ServerEnv = z
  .object({
    DATABASE_URL: z.string().startsWith("postgres"),
    BETTER_AUTH_SECRET: z.string().min(32),
    /** "1" membuka sisi staf tanpa kata sandi, tetapi hanya jika databasenya juga ditandai demo. */
    DEMO_MODE: z.enum(["", "1"]).default("").transform((value) => value === "1"),
  });
