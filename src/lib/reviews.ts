import "server-only";
import { query } from "@/lib/db";

export type PublicReview = { rating: number; comment: string; barberName: string; date: string };

/** Komentar terbaru untuk landing. Jangan menambah nama atau nomor pelanggan di sini. */
export function getPublicReviews(limit: number): Promise<PublicReview[]> {
  return query<PublicReview>(
    `select r.rating, r.comment, b.name as "barberName", public.shop_date(r.created_at) as date
       from public.reviews r join public.barbers b on b.id = r.barber_id
      where not r.is_hidden and r.comment is not null
      order by r.created_at desc limit $1`,
    [limit],
  );
}
