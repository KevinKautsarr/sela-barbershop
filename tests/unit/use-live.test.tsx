import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { useLive } from "@/lib/live/use-live";

// Kanal Supabase diganti supaya tes bisa mengirim sinyal sendiri.
const channel = vi.hoisted(() => ({
  signal: () => {},
  joined: (() => {}) as (joined: boolean) => void,
  unsubscribe: null as unknown as ReturnType<typeof import("vitest").vi.fn>,
}));
vi.mock("@/lib/live/signal", () => ({
  subscribeToQueue: (h: { onSignal: () => void; onJoined: (j: boolean) => void }) => {
    channel.signal = h.onSignal;
    channel.joined = h.onJoined;
    return channel.unsubscribe;
  },
}));

type Data = { n: number; serverTime: string };
const at = (second: number, n: number): Data => ({ n, serverTime: new Date(Date.UTC(2026, 11, 24, 7, 0, second)).toISOString() });
const respond = (data: Data) => Promise.resolve(new Response(JSON.stringify(data)));

let fetchMock: ReturnType<typeof vi.fn>;
const tick = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

beforeEach(() => {
  vi.useFakeTimers();
  channel.unsubscribe = vi.fn();
  fetchMock = vi.fn(() => respond(at(1, 1)));
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function start() {
  const hook = renderHook(() => useLive<Data>("/api/x", at(0, 0)));
  act(() => channel.joined(true));
  return hook;
}

test("sinyal beruntun hanya memicu satu pengambilan", async () => {
  const { result } = start();
  await tick(1000);
  fetchMock.mockClear();
  act(() => {
    for (let i = 0; i < 5; i++) channel.signal();
  });
  await tick(299);
  expect(fetchMock).not.toHaveBeenCalled();
  await tick(1);
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(result.current.data.n).toBe(1);
});

test("begitu tersambung, data diambil ulang untuk menutup celah", async () => {
  start();
  await tick(300);
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

test("diambil sekali lagi 5 detik kemudian, untuk sinyal yang hilang saat aliran baru disiapkan", async () => {
  start();
  await tick(4_000);
  fetchMock.mockClear();
  await tick(1_500);
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

test("HP yang dibuka lagi langsung mengambil data", async () => {
  start();
  await tick(1000);
  fetchMock.mockClear();
  act(() => void document.dispatchEvent(new Event("visibilitychange")));
  await tick(0);
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

test("setelah HP terkunci 20 menit, data lama tidak tampil sebagai live", async () => {
  const { result } = start();
  await tick(1000);
  fetchMock.mockImplementation(() => new Promise(() => {}));
  vi.setSystemTime(Date.now() + 20 * 60_000);
  act(() => void document.dispatchEvent(new Event("visibilitychange")));
  expect(result.current.state).toBe("offline");
});

test("berhenti total ketika tidak aktif lagi", async () => {
  const { rerender } = renderHook(({ active }) => useLive<Data>("/api/x", at(0, 0), active), {
    initialProps: { active: true },
  });
  act(() => channel.joined(true));
  await tick(1000);
  rerender({ active: false });
  fetchMock.mockClear();
  await tick(120_000);
  expect(channel.unsubscribe).toHaveBeenCalledTimes(1);
  expect(fetchMock).not.toHaveBeenCalled();
});

test("polling 60 detik saat tersambung, 10 detik saat putus", async () => {
  start();
  await tick(6000);
  fetchMock.mockClear();
  await tick(53_000);
  expect(fetchMock).not.toHaveBeenCalled();
  await tick(3_000);
  expect(fetchMock).toHaveBeenCalledTimes(1);

  act(() => channel.joined(false));
  fetchMock.mockClear();
  await tick(30_000);
  expect(fetchMock).toHaveBeenCalledTimes(3);
});

test("jawaban lama yang datang terlambat diabaikan", async () => {
  const { result } = start();
  await tick(1000);
  let releaseOld!: (r: Response) => void;
  fetchMock.mockImplementationOnce(() => new Promise<Response>((r) => (releaseOld = r)));
  act(() => void result.current.refresh());
  fetchMock.mockImplementationOnce(() => respond(at(9, 9)));
  act(() => void result.current.refresh());
  await tick(0);
  expect(result.current.data.n).toBe(9);
  releaseOld(new Response(JSON.stringify(at(5, 5))));
  await tick(0);
  expect(result.current.data.n).toBe(9);
});

test("gagal mengambil: data lama bertahan dan status menjadi offline", async () => {
  const { result } = start();
  await tick(1000);
  const { lastOkAt } = result.current;
  expect(result.current.state).toBe("live");
  fetchMock.mockImplementation(() => Promise.reject(new TypeError("offline")));
  act(() => channel.joined(false));
  await tick(40_000);
  expect(result.current.data.n).toBe(1);
  expect(result.current.lastOkAt).toBe(lastOkAt);
  expect(result.current.state).toBe("offline");
});

test("HP kehilangan jaringan: langsung offline, lalu mengambil data begitu kembali", async () => {
  const { result } = start();
  await tick(6000);
  fetchMock.mockClear();
  act(() => void window.dispatchEvent(new Event("offline")));
  expect(result.current.state).toBe("offline");
  act(() => void window.dispatchEvent(new Event("online")));
  await tick(0);
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(result.current.state).toBe("live");
});

test("semua dibersihkan saat halaman ditinggalkan", async () => {
  const { unmount } = start();
  await tick(1000);
  fetchMock.mockClear();
  unmount();
  await tick(120_000);
  expect(channel.unsubscribe).toHaveBeenCalledTimes(1);
  expect(fetchMock).not.toHaveBeenCalled();
});

test("pulih sendiri walau data awal gagal dimuat", async () => {
  const { result } = renderHook(() => useLive<Data | null>("/api/x", null));
  act(() => channel.joined(true));
  await tick(300);
  expect(result.current.data?.n).toBe(1);
});

test("gagal saat HP baru dibuka: dicoba lagi dalam 3 detik, lalu menyerah ke polling", async () => {
  const { result } = start();
  await tick(6_000);
  fetchMock.mockClear();
  fetchMock.mockImplementationOnce(() => Promise.reject(new TypeError("belum ada wifi")));
  fetchMock.mockImplementationOnce(() => respond(at(7, 7)));
  act(() => void document.dispatchEvent(new Event("visibilitychange")));
  await tick(0);
  await tick(3_000);
  expect(fetchMock).toHaveBeenCalledTimes(2);
  expect(result.current.data.n).toBe(7);

  fetchMock.mockClear();
  fetchMock.mockImplementation(() => Promise.reject(new TypeError("mati")));
  act(() => void document.dispatchEvent(new Event("visibilitychange")));
  for (let i = 0; i < 10; i++) await tick(3_000);
  expect(fetchMock).toHaveBeenCalledTimes(4);
});
