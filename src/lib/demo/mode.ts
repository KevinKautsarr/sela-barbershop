import "server-only";
import { serverEnv } from "@/lib/env.server";

export const isDemo = serverEnv.DEMO_MODE;
