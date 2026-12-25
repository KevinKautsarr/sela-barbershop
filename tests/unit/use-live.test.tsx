import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { useLive } from "@/lib/live/use-live";

type Data = { n: number; serverTime: string; pollMs: number };
const at = (second: number, n: number, pollMs = 5_000): Data => ({
  n,
  serverTime: new Date(Date.UTC(2026, 11, 24, 7, 0, second)).toISOString(),
  pollMs,
});
const respond = (data: Data) => Promise.resolve(new Response(JSON.stringify(data)));

let fetchMock: ReturnType<typeof vi.fn>;
const tick = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const wake = () => act(() => void document.dispatchEvent(new Event("visibilitychange")));

beforeEach(() => {
  vi.useFakeTimers();
  fetchMock = vi.fn(() => respond(at(1, 1)));
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const start = (initial = at(0, 0)) => renderHook(() => useLive<Data>("/api/x", initial));

test("data diambil tiap 5 detik", async () => {
  const { result } = start();
  await tick(4_999);
  expect(fetchMock).not.toHaveBeenCalled();
  await tick(1);
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(result.current.data.n).toBe(1);
  await tick(10_000);
  expect(fetchMock).toHaveBeenCalledTimes(3);
  expect(result.current.state).toBe("live");
});

test("jeda mengikuti server: melambat saat tutup, cepat lagi saat buka", async () => {
  fetchMock.mockImplementation(() => respond(at(2, 2)));
  const { result } = start(at(0, 0, 600_000));
  await tick(599_000);
  expect(fetchMock).not.toHaveBeenCalled();
  expect(result.current.state).toBe("live");
  await tick(1_000);
  expect(fetchMock).toHaveBeenCalledTimes(1);
  await tick(5_000);
  expect(fetchMock).toHaveBeenCalledTimes(2);
});

test("permintaan tidak menumpuk saat server lambat", async () => {
  start();
  fetchMock.mockImplementation(() => new Promise(() => {}));
  await tick(30_000);
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

test("HP yang dibuka lagi langsung mengambil data", async () => {
  start();
  wake();
  await tick(0);
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

test("setelah HP terkunci 20 menit, data lama tidak tampil sebagai live", async () => {
  const { result } = start();
  await tick(1000);
  fetchMock.mockImplementation(() => new Promise(() => {}));
  vi.setSystemTime(Date.now() + 20 * 60_000);
  wake();
  expect(result.current.state).toBe("offline");
});

test("berhenti total ketika tidak aktif lagi", async () => {
  const { rerender } = renderHook(({ active }) => useLive<Data>("/api/x", at(0, 0), active), {
    initialProps: { active: true },
  });
  await tick(5_000);
  rerender({ active: false });
  fetchMock.mockClear();
  await tick(120_000);
  expect(fetchMock).not.toHaveBeenCalled();
});

test("jawaban lama yang datang terlambat diabaikan", async () => {
  const { result } = start();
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
  await tick(5_000);
  const { lastOkAt } = result.current;
  fetchMock.mockImplementation(() => Promise.reject(new TypeError("offline")));
  await tick(30_000);
  expect(result.current.data.n).toBe(1);
  expect(result.current.lastOkAt).toBe(lastOkAt);
  expect(result.current.state).toBe("offline");
});

test("HP kehilangan jaringan: langsung offline, lalu mengambil data begitu kembali", async () => {
  const { result } = start();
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
  unmount();
  await tick(120_000);
  expect(fetchMock).not.toHaveBeenCalled();
});

test("pulih sendiri walau data awal gagal dimuat", async () => {
  const { result } = renderHook(() => useLive<Data | null>("/api/x", null));
  await tick(5_000);
  expect(result.current.data?.n).toBe(1);
});

test("saat tutup pun, kegagalan setelah HP dibuka dicoba lagi 3 kali tanpa menunggu 10 menit", async () => {
  const { result } = start(at(0, 0, 600_000));
  fetchMock.mockImplementationOnce(() => Promise.reject(new TypeError("belum ada wifi")));
  fetchMock.mockImplementationOnce(() => respond(at(7, 7, 600_000)));
  wake();
  await tick(0);
  await tick(3_000);
  expect(fetchMock).toHaveBeenCalledTimes(2);
  expect(result.current.data.n).toBe(7);

  fetchMock.mockClear();
  fetchMock.mockImplementation(() => Promise.reject(new TypeError("mati")));
  wake();
  for (let i = 0; i < 10; i++) await tick(3_000);
  expect(fetchMock).toHaveBeenCalledTimes(4);
});
