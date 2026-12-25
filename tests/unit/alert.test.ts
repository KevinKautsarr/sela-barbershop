import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createChime } from "@/lib/alert";

let context: { state: string; resume: ReturnType<typeof vi.fn>; started: number };
let visible: () => void;

const remember = (audio: typeof context) => void (context = audio);

beforeEach(() => {
  const param = { setValueAtTime() {}, exponentialRampToValueAtTime() {} };
  class FakeAudio {
    state = "suspended";
    currentTime = 0;
    destination = {};
    started = 0;
    resume = vi.fn(async () => void (this.state = "running"));
    createGain = () => ({ gain: param, connect: () => {} });
    createOscillator = () => ({
      frequency: { value: 0 },
      connect: (next: unknown) => next,
      start: () => void this.started++,
      stop() {},
    });
  }
  vi.stubGlobal(
    "AudioContext",
    class extends FakeAudio {
      constructor() {
        super();
        remember(this);
      }
    },
  );
  vi.stubGlobal("document", {
    visibilityState: "visible",
    addEventListener: (_: string, listener: () => void) => (visible = listener),
  });
});
afterEach(() => vi.unstubAllGlobals());

test("bunyi dihidupkan lagi saat HP dibuka setelah dikunci", async () => {
  await createChime().arm();
  context.state = "suspended";
  visible();
  expect(context.state).toBe("running");
});

test("panggilan saat audio tertidur tetap dibunyikan", async () => {
  const chime = createChime();
  await chime.arm();
  const before = context.started;
  context.state = "interrupted";
  chime.play();
  expect(context.state).toBe("running");
  expect(context.started).toBe(before + 2);
});

test("tanpa ketukan izin, tidak ada bunyi dan tidak ada kesalahan", () => {
  expect(() => createChime().play()).not.toThrow();
});
