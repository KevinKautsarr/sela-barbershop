import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { Unavailable } from "@/components/unavailable";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

test("mencoba lagi sendiri tiap 10 detik, karena tidak ada orang di depan TV", () => {
  const retry = vi.fn();
  render(<Unavailable retry={retry} />);
  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Belum tersambung.");
  expect(retry).not.toHaveBeenCalled();
  act(() => void vi.advanceTimersByTime(20_000));
  expect(retry).toHaveBeenCalledTimes(2);
});

test("bisa dicoba saat itu juga", () => {
  const retry = vi.fn();
  render(<Unavailable retry={retry} />);
  fireEvent.click(screen.getByRole("button", { name: "Coba lagi" }));
  expect(retry).toHaveBeenCalledTimes(1);
});
