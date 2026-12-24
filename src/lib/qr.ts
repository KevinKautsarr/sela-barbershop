import "server-only";
import QRCode from "qrcode";
import { env } from "@/lib/env";

export const joinUrl = new URL("/antre", env.NEXT_PUBLIC_SITE_URL).toString();

/** QR ke halaman ambil nomor, sebagai data URI SVG hitam di atas putih supaya mudah dipindai. */
export async function joinQr(): Promise<string> {
  const svg = await QRCode.toString(joinUrl, { type: "svg", margin: 2, errorCorrectionLevel: "M" });
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}
