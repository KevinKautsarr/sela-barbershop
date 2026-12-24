import { createBrowserClient } from "@/lib/supabase/browser";

type Handlers = { onSignal: () => void; onJoined: (joined: boolean) => void };

/** Sinyal "ada perubahan" dari database. Tidak membawa data. */
export function subscribeToQueue({ onSignal, onJoined }: Handlers): () => void {
  const client = createBrowserClient();
  const channel = client
    // Nama topik harus "queue"; realtime.send di database mengirim ke sana.
    .channel("queue")
    .on("broadcast", { event: "changed" }, onSignal)
    .subscribe((status) => onJoined(status === "SUBSCRIBED"));
  return () => void client.removeChannel(channel);
}
