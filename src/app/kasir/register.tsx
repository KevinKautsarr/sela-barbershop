"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Button } from "@/components/button";
import { Field } from "@/components/field";
import { LiveBadge } from "@/components/live-badge";
import { Segmented } from "@/components/segmented";
import { StaffHeader, StaffLink } from "@/components/staff-header";
import type { StaffRole } from "@/lib/auth";
import { formatClock, formatDate, formatIdr, parseIdr } from "@/lib/format";
import { useLive } from "@/lib/live/use-live";
import { cartTotal, cashSuggestions, change, type CartLine } from "@/lib/sales/cart";
import { methodName, type PayMethod, type Product, type RecentSale, type Register, type UnpaidTicket } from "@/lib/sales/types";
import { checkoutAction } from "./actions";

/** Sama dengan batas per produk di database. */
const MAX_QTY = 100;
const UNSURE = "Belum pasti tercatat. Tekan lagi, tidak akan tercatat dua kali.";

type Receipt = { number: number | null; totalIdr: number; changeIdr: number | null };
type Problem = { message: string; locked?: boolean; field?: boolean };

export function RegisterScreen({ initial, role }: { initial: Register; role: StaffRole }) {
  const { data, state, refresh } = useLive("/api/staff/register", initial);
  const [step, setStep] = useState<"pilih" | "bayar">("pilih");
  const [ticket, setTicket] = useState<UnpaidTicket | null>(null);
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [method, setMethod] = useState<PayMethod>("cash");
  const [received, setReceived] = useState("");
  const [problem, setProblem] = useState<Problem | null>(null);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [pending, startTransition] = useTransition();
  // Tetap sama sampai pembayaran ini pasti tercatat, supaya kiriman ulang tidak menjadi transaksi kedua.
  const key = useRef<string | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const receiptBox = useRef<HTMLDivElement>(null);
  const cashInput = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (receipt) receiptBox.current?.focus();
  }, [receipt]);
  useEffect(() => {
    if (step !== "bayar") return;
    heading.current?.focus({ preventScroll: true });
    // Di HP langkah ini menggantikan daftar, jadi mulai dari atas.
    if (!matchMedia("(min-width: 48rem)").matches) scrollTo(0, 0);
  }, [step, ticket]);
  useEffect(() => {
    if (problem?.field) cashInput.current?.querySelector("input")?.focus();
  }, [problem]);

  const lines: CartLine[] = data.products
    .filter((p) => quantities[p.id] > 0)
    .map((p) => ({ productId: p.id, name: p.name, unitPriceIdr: p.priceIdr, qty: quantities[p.id], stock: p.stock }));
  const total = cartTotal(ticket?.priceIdr ?? 0, lines);
  const empty = !ticket && lines.length === 0;
  const cash = parseIdr(received);
  const back = cash === null ? null : change(total, cash);

  function choose(next: UnpaidTicket | null) {
    setTicket(next);
    setReceived("");
    setProblem((now) => (now?.locked ? now : null));
    setReceipt(null);
    setStep("bayar");
  }

  function clear() {
    key.current = null;
    setTicket(null);
    setQuantities({});
    setReceived("");
    setProblem(null);
    setStep("pilih");
  }

  function pay() {
    if (method === "cash" && cash === null) return setProblem({ message: "Isi uang yang diterima.", field: true });
    if (method === "cash" && back === null) return setProblem({ message: "Uang diterima kurang dari total.", field: true });
    setProblem(null);
    key.current ??= crypto.randomUUID();
    const input = {
      ticketId: ticket?.id ?? null,
      products: lines.map(({ productId, qty }) => ({ productId, qty })),
      method,
      cashReceived: method === "cash" ? cash : null,
      expectedTotal: total,
      idempotencyKey: key.current,
    };
    startTransition(async () => {
      try {
        const result = await checkoutAction(input);
        if (result.ok) {
          clear();
          setReceipt({ number: ticket?.number ?? null, totalIdr: result.totalIdr, changeIdr: result.changeIdr });
        } else {
          setProblem({ message: result.code === "UNKNOWN" ? UNSURE : result.message, locked: result.code === "KEY_REUSED" });
        }
      } catch {
        setProblem({ message: UNSURE });
      }
      refresh();
    });
  }

  const today = data.unpaid.filter((t) => t.today);
  const older = data.unpaid.filter((t) => !t.today);
  const locked = pending || problem?.locked === true;

  return (
    <div className="flex min-h-dvh flex-col">
      <StaffHeader badge={<LiveBadge state={state} serverTime={data.serverTime} />}>
        <StaffLink href="/kapster">Panel kapster</StaffLink>
        {role === "owner" && <StaffLink href="/kelola">Kelola</StaffLink>}
      </StaffHeader>
      <main className="mx-auto w-full max-w-6xl flex-1 px-5 pt-5 md:pt-8">
        <h1 className="sr-only">Kasir</h1>
        <div role="status" ref={receiptBox} tabIndex={-1} className="scroll-mt-5 outline-none">
          {receipt && (
            <div className="mb-6 rounded-panel bg-lapangan px-5 py-4 text-garis">
              <p>
                {receipt.number === null ? "Penjualan produk" : `Nomor ${receipt.number}`} tercatat, {formatIdr(receipt.totalIdr)}.
              </p>
              {receipt.changeIdr !== null && <p className="text-xl font-semibold">Kembalian {formatIdr(receipt.changeIdr)}</p>}
            </div>
          )}
        </div>
        <div className="grid grid-cols-1 gap-7 md:grid-cols-2 md:gap-10">
          <div className={`${step === "bayar" ? "hidden md:grid" : "grid"} grid-cols-1 content-start gap-7 pb-10`}>
            <section aria-labelledby="belum-dibayar">
              <h2 id="belum-dibayar" className="text-lg font-semibold">
                Belum dibayar
              </h2>
              {today.length === 0 ? (
                <p className="mt-2 text-redup">Belum ada yang perlu dibayar. Nomor muncul di sini setelah kapster menekan Selesai.</p>
              ) : (
                <TicketList tickets={today} chosen={ticket?.id} disabled={locked} onChoose={choose} />
              )}
              <Button variant="garis" className="mt-4" disabled={locked} onClick={() => choose(null)}>
                Jual produk saja
              </Button>
            </section>
            {older.length > 0 && (
              <section aria-labelledby="hari-lalu">
                <h2 id="hari-lalu" className="text-lg font-semibold">
                  Dari hari sebelumnya
                </h2>
                <TicketList tickets={older} chosen={ticket?.id} disabled={locked} onChoose={choose} />
              </section>
            )}
            {data.recent.length > 0 && <Recent sales={data.recent} />}
          </div>

          <section
            aria-labelledby="rincian"
            className={`${step === "pilih" ? "hidden md:grid" : "grid"} grid-cols-1 content-start gap-6 md:pb-10`}
          >
            <div>
              <Button variant="garis" className="mb-4 md:hidden" disabled={pending} onClick={() => setStep("pilih")}>
                Kembali ke daftar
              </Button>
              <h2 id="rincian" ref={heading} tabIndex={-1} className="text-xl font-semibold wrap-anywhere outline-none">
                {ticket ? `Nomor ${ticket.number}, ${ticket.customerName}` : "Produk saja"}
              </h2>
              {ticket && (
                <p className="mt-1 flex flex-wrap justify-between gap-x-4">
                  <span>
                    {ticket.serviceName} oleh {ticket.barberName}
                  </span>
                  <span className="tabular-nums">{formatIdr(ticket.priceIdr)}</span>
                </p>
              )}
            </div>
            <fieldset disabled={locked} className="grid min-w-0 grid-cols-1 gap-6">
              <legend className="sr-only">Isi pembayaran</legend>
              <div>
                <h3 className="font-semibold">Tambah produk</h3>
                <ul className="mt-2 divide-y divide-tinta/12 border-y border-tinta/12">
                  {data.products.map((p) => (
                    <ProductRow
                      key={p.id}
                      product={p}
                      qty={quantities[p.id] ?? 0}
                      onChange={(qty) => {
                        setQuantities((now) => ({ ...now, [p.id]: qty }));
                        setReceipt(null);
                      }}
                    />
                  ))}
                </ul>
              </div>
              <Segmented
                legend="Cara bayar"
                name="method"
                options={[
                  { value: "cash", label: methodName.cash },
                  { value: "qris", label: methodName.qris },
                ]}
                value={method}
                onChange={setMethod}
              />
              {method === "qris" ? (
                <p>Pastikan pembayaran masuk di aplikasi QRIS toko.</p>
              ) : (
                <div ref={cashInput} className="grid grid-cols-1 gap-3">
                  <Field label="Uang diterima" error={problem?.field ? problem.message : undefined}>
                    {(props) => (
                      <input
                        {...props}
                        inputMode="numeric"
                        autoComplete="off"
                        maxLength={13}
                        value={received}
                        onChange={(e) => {
                          setReceived(e.target.value);
                          if (problem?.field) setProblem(null);
                        }}
                      />
                    )}
                  </Field>
                  {!empty && (
                    <div className="flex flex-wrap gap-2">
                      {cashSuggestions(total).map((amount) => (
                        <Button
                          key={amount}
                          variant="garis"
                          onClick={() => {
                            setReceived(formatIdr(amount).replace("Rp", ""));
                            if (problem?.field) setProblem(null);
                          }}
                        >
                          {formatIdr(amount)}
                        </Button>
                      ))}
                    </div>
                  )}
                  {!empty && cash !== null && (
                    <p role="status" className={`text-lg font-semibold ${back === null ? "text-merah" : ""}`}>
                      {back === null ? `Kurang ${formatIdr(total - cash)}` : `Kembalian ${formatIdr(back)}`}
                    </p>
                  )}
                </div>
              )}
            </fieldset>
            <div className="bilah-bawah sticky bottom-0 z-10 -mx-5 grid grid-cols-1 gap-3 border-t border-tinta/12 bg-matras px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:static md:mx-0 md:px-0">
              {problem && !problem.field && (
                <p role="alert" className="font-semibold text-merah">
                  {problem.message}
                </p>
              )}
              <p className="flex flex-wrap items-baseline justify-between gap-x-4 text-xl font-semibold">
                Total <span className="tabular-nums">{formatIdr(total)}</span>
              </p>
              {problem?.locked && (
                <Button variant="garis" onClick={clear}>
                  Mulai transaksi baru
                </Button>
              )}
              <Button size="lg" pending={pending} disabled={empty || locked} onClick={pay}>
                Catat pembayaran
              </Button>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}

type ListProps = { tickets: UnpaidTicket[]; chosen?: string; disabled: boolean; onChoose: (ticket: UnpaidTicket) => void };

function TicketList({ tickets, chosen, disabled, onChoose }: ListProps) {
  return (
    <ul className="mt-2 divide-y divide-tinta/12 border-y border-tinta/12">
      {tickets.map((t) => (
        <li key={t.id}>
          <button
            type="button"
            aria-pressed={t.id === chosen}
            disabled={disabled}
            onClick={() => onChoose(t)}
            className="group flex min-h-14 w-full flex-wrap items-center gap-x-4 px-2 py-2.5 text-left transition-colors duration-180 not-aria-pressed:hover:bg-garis aria-pressed:bg-lapangan aria-pressed:text-garis disabled:cursor-not-allowed"
          >
            <span className="angka min-w-10 text-xl">{t.number}</span>
            <span className="min-w-0 flex-1 basis-28">
              <span className="block font-semibold wrap-anywhere">{t.customerName}</span>
              <span className="block text-sm text-redup group-aria-pressed:text-garis">
                {t.serviceName}, {t.barberName}
                {!t.today && `, ${formatDate(t.date)}`}
              </span>
            </span>
            <span className="ml-auto tabular-nums">{formatIdr(t.priceIdr)}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function ProductRow({ product, qty, onChange }: { product: Product; qty: number; onChange: (qty: number) => void }) {
  const { name, priceIdr, stock } = product;
  return (
    <li className="flex min-h-16 flex-wrap items-center gap-x-4 gap-y-1 py-2">
      <span className="min-w-0 flex-1 basis-28">
        <span className="block font-semibold wrap-anywhere">{name}</span>
        <span className="block text-sm text-redup tabular-nums">
          {formatIdr(priceIdr)}
          {stock > 0 && `, sisa ${stock}`}
        </span>
      </span>
      {stock === 0 && qty === 0 ? (
        <span className="ml-auto font-semibold text-redup">Habis</span>
      ) : (
        <span className="ml-auto flex items-center gap-1">
          <Button variant="garis" className="min-w-12" aria-label={`Kurangi ${name}`} disabled={qty === 0} onClick={() => onChange(qty - 1)}>
            <span aria-hidden="true">−</span>
          </Button>
          <output aria-label={`Jumlah ${name}`} className="min-w-9 text-center text-lg font-semibold tabular-nums">
            {qty}
          </output>
          <Button
            variant="garis"
            className="min-w-12"
            aria-label={`Tambah ${name}`}
            disabled={qty >= Math.min(stock, MAX_QTY)}
            onClick={() => onChange(qty + 1)}
          >
            <span aria-hidden="true">+</span>
          </Button>
        </span>
      )}
    </li>
  );
}

function Recent({ sales }: { sales: RecentSale[] }) {
  return (
    <section aria-labelledby="transaksi">
      <h2 id="transaksi" className="text-lg font-semibold">
        Transaksi hari ini
      </h2>
      <ul className="mt-2 divide-y divide-tinta/12 border-y border-tinta/12">
        {sales.map((s) => (
          <li key={s.id} className="flex flex-wrap items-baseline gap-x-4 py-2.5">
            <span className="min-w-12 text-sm text-redup tabular-nums">{formatClock(s.createdAt)}</span>
            <span className="min-w-0 flex-1 basis-28">
              <span className="block wrap-anywhere">{s.items}</span>
              <span className="block text-sm text-redup">
                {s.number === null ? "Tanpa nomor" : `Nomor ${s.number}`}, {methodName[s.method]}
              </span>
            </span>
            <span className="ml-auto tabular-nums">{s.voided ? "Dibatalkan" : formatIdr(s.totalIdr)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
