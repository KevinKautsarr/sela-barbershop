import "server-only";
import { z } from "zod";

export const serverEnv = z
  .object({ SUPABASE_SECRET_KEY: z.string().min(1) })
  .parse({ SUPABASE_SECRET_KEY: process.env.SUPABASE_SECRET_KEY });
