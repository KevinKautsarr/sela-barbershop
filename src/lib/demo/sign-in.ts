import type { BetterAuthPlugin } from "better-auth";
import { APIError, createAuthEndpoint } from "better-auth/api";
import { setSessionCookie } from "better-auth/cookies";
import { z } from "zod";

/** Membuat sesi untuk akun contoh tanpa kata sandi. Pemanggilnya wajib memeriksa mode dan penanda demo. */
export const demoSignIn = () =>
  ({
    id: "demo-sign-in",
    endpoints: {
      demoSignIn: createAuthEndpoint("/demo/sign-in", { method: "POST", body: z.object({ email: z.email() }) }, async (ctx) => {
        const found = await ctx.context.internalAdapter.findUserByEmail(ctx.body.email);
        if (!found) throw new APIError("UNAUTHORIZED", { message: "Akun contoh belum dibuat." });
        const session = await ctx.context.internalAdapter.createSession(found.user.id);
        await setSessionCookie(ctx, { session, user: found.user });
        return ctx.json({ ok: true });
      }),
    },
  }) satisfies BetterAuthPlugin;
