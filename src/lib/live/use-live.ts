"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { connectionState, type LiveState } from "./connection";
import { POLL_OPEN } from "@/lib/queue/poll";

const CLOCK = 5_000;
const TIMEOUT = 10_000;
/** Jaringan sering belum siap tepat setelah HP dibuka. */
const RETRY = 2_500;
const MAX_RETRIES = 3;

/**
 * Snapshot yang disegarkan berkala, dengan jeda yang ditentukan server lewat `pollMs`.
 * `active = false` menghentikan semuanya.
 */
export type LiveData<T> = { data: T; state: LiveState; lastOkAt: number; refresh: () => void };

export function useLive<T extends { serverTime: string; pollMs: number } | null>(url: string, initial: T, active = true): LiveData<T> {
  const [data, setData] = useState<T>(initial);
  const [offline, setOffline] = useState(false);
  const [lastOkAt, setLastOkAt] = useState(() => Date.now());
  const [now, setNow] = useState(lastOkAt);
  const mounted = useRef(false);
  const failures = useRef(0);
  const inFlight = useRef(0);
  const pollMs = data?.pollMs ?? POLL_OPEN;
  const [retry, setRetry] = useState(0);

  const refresh = useCallback(async () => {
    const failed = () => {
      if (mounted.current && failures.current++ < MAX_RETRIES) setRetry((n) => n + 1);
    };
    inFlight.current++;
    try {
      const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(TIMEOUT) });
      if (!response.ok) return failed();
      const next = (await response.json()) as NonNullable<T>;
      if (!mounted.current) return;
      failures.current = 0;
      // Jawaban bisa datang tidak berurutan; yang lebih tua dibuang.
      setData((current) => (current && Date.parse(next.serverTime) < Date.parse(current.serverTime) ? current : next));
      setLastOkAt(Date.now());
      setNow(Date.now());
    } catch {
      // Umur data yang menentukan kapan status menjadi offline.
      failed();
    } finally {
      inFlight.current--;
    }
  }, [url]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (!active) return;
    const wake = () => {
      if (document.visibilityState !== "visible") return;
      setNow(Date.now());
      failures.current = 0;
      void refresh();
    };
    const goOnline = () => {
      setOffline(false);
      wake();
    };
    const goOffline = () => setOffline(true);

    const clock = setInterval(() => setNow(Date.now()), CLOCK);
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    return () => {
      clearInterval(clock);
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, [active, refresh]);

  useEffect(() => {
    if (!active || retry === 0) return;
    const timer = setTimeout(() => void refresh(), RETRY);
    return () => clearTimeout(timer);
  }, [active, retry, refresh]);

  useEffect(() => {
    if (!active) return;
    const poll = setInterval(() => {
      // Server yang lambat tidak perlu ditambah antrean permintaan.
      if (inFlight.current === 0) void refresh();
    }, pollMs);
    return () => clearInterval(poll);
  }, [active, pollMs, refresh]);

  return { data, state: offline ? "offline" : connectionState({ lastOkAt, now, pollMs }), lastOkAt, refresh };
}
