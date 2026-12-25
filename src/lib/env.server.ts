import "server-only";
import { z } from "zod";

export const serverEnv = z
  .object({ DATABASE_URL: z.string().startsWith("postgres"), BETTER_AUTH_SECRET: z.string().min(32) })
  .parse({ DATABASE_URL: process.env.DATABASE_URL, BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET });
