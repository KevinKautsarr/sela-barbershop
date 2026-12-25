"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { connectionState, type LiveState } from "./connection";
import { subscribeToQueue } from "./signal";

const DEBOUNCE = 300;
/** Realtime bisa melewatkan sinyal di detik-detik pertama setelah tersambung. */
const SETTLE = 5_000;
const POLL_JOINED = 60_000;
const POLL_DISCONNECTED = 10_000;
const CLOCK = 5_000;
const TIMEOUT = 10_000;
/** Jaringan sering belum siap tepat setelah HP dibuka. */
const RETRY = 2_500;
const MAX_RETRIES = 3;

/**
 * Snapshot yang selalu disegarkan: sinyal realtime memicu pengambilan ulang,
 * polling menjadi cadangan. `active = false` menghentikan semuanya.
 */
export type LiveData<T> = { data: T; state: LiveState; lastOkAt: number; refresh: () => void };

export function useLive<T extends { serverTime: string } | null>(url: string, initial: T, active = true): LiveData<T> {
  const [data, setData] = useState<T>(initial);
  const [joined, setJoined] = useState(false);
  const [offline, setOffline] = useState(false);
  const [lastOkAt, setLastOkAt] = useState(() => Date.now());
  const [now, setNow] = useState(lastOkAt);
  const mounted = useRef(false);
  const failures = useRef(0);
  const [retry, setRetry] = useState(0);

  const refresh = useCallback(async () => {
    const failed = () => {
      if (mounted.current && failures.current++ < MAX_RETRIES) setRetry((n) => n + 1);
    };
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
    let timer: ReturnType<typeof setTimeout> | undefined;
    let settle: ReturnType<typeof setTimeout> | undefined;
    const schedule = () => {
      timer ??= setTimeout(() => {
        timer = undefined;
        void refresh();
      }, DEBOUNCE);
    };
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

    const unsubscribe = subscribeToQueue({
      onSignal: schedule,
      onJoined: (value) => {
        setJoined(value);
        clearTimeout(settle);
        if (!value) return;
        schedule();
        settle = setTimeout(schedule, SETTLE - DEBOUNCE);
      },
    });
    const clock = setInterval(() => setNow(Date.now()), CLOCK);
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    return () => {
      unsubscribe();
      clearTimeout(timer);
      clearTimeout(settle);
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
    const poll = setInterval(() => void refresh(), joined ? POLL_JOINED : POLL_DISCONNECTED);
    return () => clearInterval(poll);
  }, [active, joined, refresh]);

  return { data, state: offline ? "offline" : connectionState({ joined, lastOkAt, now }), lastOkAt, refresh };
}
