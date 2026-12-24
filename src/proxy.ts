import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { DEVICE_COOKIE, deviceCookieOptions } from "@/lib/device-cookie";
import { env } from "@/lib/env";

export async function proxy(request: NextRequest) {
  if (request.nextUrl.pathname === "/antre") return withDevice(request);
  return withFreshSession(request);
}

/** Sebelum form dikirim, supaya kirim ulang dikenali sebagai perangkat yang sama. */
function withDevice(request: NextRequest) {
  const response = NextResponse.next();
  if (!request.cookies.has(DEVICE_COOKIE)) {
    response.cookies.set(DEVICE_COOKIE, crypto.randomUUID(), deviceCookieOptions);
  }
  return response;
}

/** Hanya memperpanjang sesi staf. Izin diperiksa di requireStaff() dan di database. */
async function withFreshSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  const client = createServerClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        for (const { name, value } of list) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of list) response.cookies.set(name, value, options);
      },
    },
  });
  await client.auth.getUser();
  return response;
}

export const config = {
  matcher: ["/antre", "/masuk", "/kapster/:path*", "/kasir/:path*", "/kelola/:path*", "/api/staff/:path*"],
};
