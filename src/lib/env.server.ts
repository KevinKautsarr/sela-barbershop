import "server-only";
import { ServerEnv } from "./env.schema";

export const serverEnv = ServerEnv.parse(process.env);
