import { z } from "zod";

// Next.js hanya menyisipkan NEXT_PUBLIC_* ke bundel browser jika ditulis utuh seperti ini.
export const env = z
  .object({ NEXT_PUBLIC_SITE_URL: z.url() })
  .parse({ NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL });
