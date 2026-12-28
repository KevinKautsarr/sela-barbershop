import type { Metadata } from "next";
import { requireStaff } from "@/lib/auth";
import { asStaff } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { HideButton } from "./hide-button";

export const metadata: Metadata = { title: "Ulasan" };

const LIMIT = 100;
type Row = { ticket_id: string; number: number; barber: string; rating: number; comment: string | null; is_hidden: boolean; date: string };

export default async function Page() {
  const { userId } = await requireStaff(["owner"]);
  const data = await asStaff(userId, (q) =>
    q<Row>(
      `select r.ticket_id, t.number, b.name as barber, r.rating, r.comment, r.is_hidden, t.service_date as date
         from public.reviews r join public.tickets t on t.id = r.ticket_id join public.barbers b on b.id = r.barber_id
        order by r.created_at desc limit $1`,
      [LIMIT],
    ),
  );

  return (
    <>
      <h1 className="text-2xl font-semibold">Ulasan</h1>
      <p className="mt-2 max-w-[65ch] text-redup">
        Tiga komentar terbaru tampil di halaman depan tanpa nama. Komentar yang disembunyikan tetap dihitung bintangnya.
      </p>
      {data.length === 0 ? (
        <p className="mt-6">Belum ada ulasan. Pelanggan bisa memberi ulasan dari halaman nomornya setelah selesai.</p>
      ) : (
        <ul className="mt-4 divide-y divide-tinta/12 border-y border-tinta/12">
          {data.map((r) => (
            <li key={r.ticket_id} className="flex flex-wrap items-center gap-x-6 gap-y-2 py-4">
              <div className="min-w-0 flex-1 basis-48">
                <p className={`max-w-[65ch] wrap-anywhere ${r.is_hidden || !r.comment ? "text-redup" : ""}`}>
                  {r.comment ?? "Tanpa komentar"}
                </p>
                <p className="text-sm text-redup">
                  {r.rating} dari 5 untuk {r.barber}, nomor {r.number}, {formatDate(r.date)}
                  {r.is_hidden && ", disembunyikan"}
                </p>
              </div>
              {r.comment && <HideButton ticketId={r.ticket_id} number={r.number} hidden={r.is_hidden} />}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
