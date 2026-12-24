import { NextResponse, type NextRequest } from "next/server";
import { DEVICE_COOKIE, deviceCookieOptions } from "@/lib/device-cookie";

export function proxy(request: NextRequest) {
  const response = NextResponse.next();
  // Sebelum form dikirim, supaya kirim ulang dikenali sebagai perangkat yang sama.
  if (!request.cookies.has(DEVICE_COOKIE)) {
    response.cookies.set(DEVICE_COOKIE, crypto.randomUUID(), deviceCookieOptions);
  }
  return response;
}

export const config = { matcher: ["/antre"] };
