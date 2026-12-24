import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTicketView } from "@/lib/queue/snapshot";
import { TicketLive } from "./ticket-live";

export const metadata: Metadata = { title: "Nomormu", robots: { index: false, follow: false } };

export default async function Page({ params }: PageProps<"/t/[token]">) {
  const { token } = await params;
  const view = await getTicketView(token);
  if (!view) notFound();
  return <TicketLive token={token} initial={view} />;
}
