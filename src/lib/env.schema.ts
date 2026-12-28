import { z } from "zod";

/** Terpisah dari env.server supaya aturannya bisa diuji tanpa env yang sebenarnya. */
export const ServerEnv = z
  .object({
    DATABASE_URL: z.string().startsWith("postgres"),
    BETTER_AUTH_SECRET: z.string().min(32),
    /** "1" hanya di situs demo, yang memakai database sendiri. */
    DEMO_MODE: z.enum(["", "1"]).default("").transform((value) => value === "1"),
    DEMO_STAFF_PASSWORD: z.string().optional(),
    /** Di situs utama: alamat situs demo, jika ada. */
    DEMO_URL: z.union([z.literal(""), z.url()]).default(""),
  })
  .refine((e) => !e.DEMO_MODE || (e.DEMO_STAFF_PASSWORD?.length ?? 0) >= 12, {
    path: ["DEMO_STAFF_PASSWORD"],
    message: "Wajib diisi, minimal 12 karakter, selama DEMO_MODE=1.",
  });
