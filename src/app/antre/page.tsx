import type { Metadata } from "next";
import { DemoNote } from "@/components/demo-note";
import { isDemo } from "@/lib/demo/mode";
import { getActiveTicketToken, getDeviceId } from "@/lib/device";
import { getQueueSnapshot } from "@/lib/queue/snapshot";
import { JoinQueue } from "./join-queue";

export const metadata: Metadata = { title: "Ambil nomor" };

export default async function Page({ searchParams }: PageProps<"/antre">) {
  const [deviceId, { layanan, kapster }] = await Promise.all([getDeviceId(), searchParams]);
  const [snapshot, activeToken] = await Promise.all([
    getQueueSnapshot(),
    deviceId ? getActiveTicketToken(deviceId) : null,
  ]);
  return (
    <>
      <DemoNote entrance />
      <JoinQueue initial={snapshot} activeToken={activeToken} wanted={{ service: layanan, barber: kapster }} asksContact={!isDemo} />
    </>
  );
}
