export const DEVICE_COOKIE = "sela_device";

export const deviceCookieOptions = {
  httpOnly: true,
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
  maxAge: 60 * 60 * 24 * 180,
  path: "/",
} as const;
