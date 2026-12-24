export type LiveState = "live" | "polling" | "offline";

const JOINED_MAX_AGE = 90_000;
const POLLING_MAX_AGE = 30_000;

/** Data hanya disebut live jika kanal tersambung dan umurnya masih wajar. */
export function connectionState({ joined, lastOkAt, now }: { joined: boolean; lastOkAt: number; now: number }): LiveState {
  if (now - lastOkAt > (joined ? JOINED_MAX_AGE : POLLING_MAX_AGE)) return "offline";
  return joined ? "live" : "polling";
}
