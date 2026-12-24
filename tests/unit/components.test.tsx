import { render, screen } from "@testing-library/react";
import { describe, expect, test } from "vitest";
import { Button } from "@/components/button";
import { Field } from "@/components/field";
import { FlipNumber } from "@/components/flip-number";
import { LiveBadge } from "@/components/live-badge";
import { StatusPill } from "@/components/status-pill";

describe("FlipNumber", () => {
  const digits = (root: HTMLElement) =>
    [...root.querySelectorAll("[data-digit]")].map((el) => el.getAttribute("data-digit")).join("");

  test("pembaca layar mendengar angka utuh, bukan digit", () => {
    render(<FlipNumber value={4} label="menunggu" />);
    const text = screen.getByText("4 menunggu");
    expect(text).toHaveClass("sr-only");
    expect(text.nextElementSibling).toHaveAttribute("aria-hidden", "true");
  });

  test("minimal dua digit, bertambah jika perlu", () => {
    const { container, rerender } = render(<FlipNumber value={4} label="x" />);
    expect(digits(container)).toBe("04");
    rerender(<FlipNumber value={104} label="x" />);
    expect(digits(container)).toBe("104");
  });

  test("tidak membalik saat pertama tampil; lalu hanya digit yang berubah", () => {
    const { container, rerender } = render(<FlipNumber value={14} label="x" />);
    const flipping = () => [...container.querySelectorAll("[data-flipping]")].map((el) => el.getAttribute("data-digit"));
    expect(flipping()).toEqual([]);
    rerender(<FlipNumber value={15} label="x" />);
    expect(flipping()).toEqual(["5"]);
  });
});

test.each([
  ["waiting", "Menunggu"],
  ["called", "Dipanggil"],
  ["serving", "Dilayani"],
  ["done", "Selesai"],
  ["skipped", "Terlewat"],
  ["cancelled", "Batal"],
] as const)("status %s punya kata dan ikon", (status, label) => {
  render(<StatusPill status={status} />);
  expect(screen.getByText(label).querySelector("svg")).toHaveAttribute("aria-hidden", "true");
});

test("LiveBadge menyebut kapan data terakhir saat putus", () => {
  const serverTime = "2026-12-24T07:32:00Z";
  const { rerender } = render(<LiveBadge state="live" serverTime={serverTime} />);
  expect(screen.getByText("Langsung")).toBeInTheDocument();
  rerender(<LiveBadge state="polling" serverTime={serverTime} />);
  expect(screen.getByText("Menyambung")).toBeInTheDocument();
  rerender(<LiveBadge state="offline" serverTime={serverTime} />);
  expect(screen.getByText("Belum tersambung. Data terakhir pukul 14.32.")).toBeInTheDocument();
});

test("tombol yang sedang bekerja terkunci tetapi namanya tetap terbaca", () => {
  render(<Button pending>Ambil nomor</Button>);
  const button = screen.getByRole("button", { name: "Ambil nomor" });
  expect(button).toBeDisabled();
  expect(button).toHaveAttribute("aria-busy", "true");
});

describe("Field", () => {
  test("petunjuk dan kesalahan terhubung ke input", () => {
    render(
      <Field label="Nama panggilan" hint="Dipakai saat memanggil" error="Isi nama panggilan.">
        {(props) => <input {...props} name="name" />}
      </Field>,
    );
    const input = screen.getByLabelText("Nama panggilan");
    expect(input).toHaveAccessibleDescription("Dipakai saat memanggil Isi nama panggilan.");
    expect(input).toBeInvalid();
  });

  test("tanpa kesalahan tidak ditandai salah", () => {
    render(<Field label="Nama">{(props) => <input {...props} />}</Field>);
    expect(screen.getByLabelText("Nama")).toBeValid();
  });
});
