import type { Metadata } from "next";
import { connection } from "next/server";
import { joinQr } from "@/lib/qr";
import { getQueueSnapshot } from "@/lib/queue/snapshot";
import { Board } from "./board";

export const metadata: Metadata = { title: "Layar antrean", robots: { index: false } };

export default async function Page() {
  await connection();
  const [snapshot, qr] = await Promise.all([getQueueSnapshot(), joinQr()]);
  return <Board initial={snapshot} qr={qr} />;
}
