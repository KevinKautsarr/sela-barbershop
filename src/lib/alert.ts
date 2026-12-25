export type Chime = { arm: () => Promise<void>; play: () => void };

/** Dua nada pendek. Browser hanya mengizinkan bunyi setelah ada ketukan, jadi arm() dipanggil dari tombol. */
export function createChime(): Chime {
  let audio: AudioContext | null = null;
  const tone = (context: AudioContext, frequency: number, at: number) => {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(0.4, at + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.6);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(at);
    oscillator.stop(at + 0.65);
  };
  // HP yang dikunci menidurkan audio; tanpa ini tombolnya bilang menyala padahal senyap.
  const wake = async () => {
    if (audio && audio.state !== "running" && document.visibilityState === "visible") {
      await audio.resume().catch(() => {});
    }
  };
  const play = () => {
    if (!audio) return;
    void wake();
    tone(audio, 784, audio.currentTime);
    tone(audio, 1047, audio.currentTime + 0.25);
  };
  return {
    async arm() {
      if (!audio) {
        audio = new AudioContext();
        document.addEventListener("visibilitychange", () => void wake());
      }
      await audio.resume();
      play();
    },
    play,
  };
}
