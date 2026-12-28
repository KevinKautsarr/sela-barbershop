import "server-only";
import { serverEnv } from "@/lib/env.server";

export const isDemo = serverEnv.DEMO_MODE;

/** Pintu masuk situs demo; null jika belum ada. */
export const demoEntrance = serverEnv.DEMO_URL ? new URL("/masuk", serverEnv.DEMO_URL).href : null;
