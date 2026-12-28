import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { formatCount, formatDate, formatIdr } from "@/lib/format";
import { parseRange, ranges, type ReportRange } from "@/lib/sales/range";
import { getReport, SALE_LIMIT } from "@/lib/sales/report";
import { DailyChart } from "./daily-chart";
import { SaleRow } from "./sale-row";

export const metadata: Metadata = { title: "Laporan" };

export default async function Page({ searchParams }: PageProps<"/kelola/laporan">) {
  const { userId } = await requireStaff(["owner"]);
  const range = parseRange((await searchParams).rentang);
  const { from, to, report, sales } = await getReport(userId, range);

  const facts = [
    ["Layanan", formatIdr(report.serviceIdr)],
    ["Produk", formatIdr(report.productIdr)],
    ["Tunai", formatIdr(report.cashIdr)],
    ["QRIS", formatIdr(report.qrisIdr)],
    ["Rata-rata tunggu", report.avgWaitMin === null ? "Belum ada" : `${report.avgWaitMin} menit`],
    ["Nomor terlewat", formatCount(report.skippedCount)],
  ];

  return (
    <>
      <h1 className="text-2xl font-semibold">Laporan</h1>
      <nav aria-label="Rentang laporan" className="mt-4">
        <ul className="inline-flex flex-wrap gap-2">
          {(Object.keys(ranges) as ReportRange[]).map((value) => (
            <li key={value}>
              <Link
                href={`/kelola/laporan?rentang=${value}`}
                aria-current={value === range ? "page" : undefined}
                className="inline-flex min-h-12 items-center rounded-kontrol border border-tepi bg-garis px-4 font-semibold hover:border-tinta aria-[current=page]:border-lapangan aria-[current=page]:bg-lapangan aria-[current=page]:text-garis"
              >
                {ranges[value]}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <div className="mt-7 grid grid-cols-1 gap-x-12 gap-y-9 md:grid-cols-2">
        <section aria-labelledby="pendapatan">
          <h2 id="pendapatan" className="font-semibold">
            Pendapatan
          </h2>
          <p className="angka text-3xl leading-tight wrap-anywhere">{formatIdr(report.revenueIdr)}</p>
          <p className="text-redup">
            {formatCount(report.saleCount)} transaksi, {from === to ? formatDate(to) : `${formatDate(from)} sampai ${formatDate(to)}`}
          </p>
          {report.revenueIdr > 0 && report.daily.length > 1 && <DailyChart daily={report.daily} />}
        </section>

        <dl className="content-start divide-y divide-tinta/12 self-start border-y border-tinta/12">
          {facts.map(([label, value]) => (
            <div key={label} className="flex flex-wrap justify-between gap-x-4 py-2.5">
              <dt>{label}</dt>
              <dd className="font-semibold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>

        {report.barbers.length > 0 && (
          <Table
            title="Komisi kapster"
            heads={["Kapster", "Komisi"]}
            rows={report.barbers.map((b) => ({ key: b.id, name: b.name, detail: `${formatCount(b.heads)} pelanggan`, value: formatIdr(b.commissionIdr) }))}
          />
        )}
        {report.topServices.length > 0 && (
          <Table
            title="Layanan terlaris"
            heads={["Layanan", "Pendapatan"]}
            rows={report.topServices.map((s) => ({ key: s.name, name: s.name, detail: `${formatCount(s.count)} kali`, value: formatIdr(s.revenueIdr) }))}
          />
        )}
      </div>

      <section aria-labelledby="transaksi" className="mt-9">
        <h2 id="transaksi" className="text-lg font-semibold">
          Transaksi
        </h2>
        {sales.length === 0 ? (
          <p className="mt-2 text-redup">Belum ada transaksi di rentang ini.</p>
        ) : (
          <>
            {sales.length === SALE_LIMIT && <p className="mt-1 text-redup">Menampilkan {SALE_LIMIT} transaksi terbaru.</p>}
            <ul className="mt-2 divide-y divide-tinta/12 border-y border-tinta/12">
              {sales.map((sale) => (
                <SaleRow key={sale.id} sale={sale} showDate={from !== to} />
              ))}
            </ul>
          </>
        )}
      </section>
    </>
  );
}

type TableProps = { title: string; heads: [string, string]; rows: { key: string; name: string; detail: string; value: string }[] };

function Table({ title, heads, rows }: TableProps) {
  return (
    <table className="w-full self-start">
      <caption className="mb-1 text-left text-lg font-semibold">{title}</caption>
      <thead>
        <tr className="text-sm text-redup">
          {heads.map((head, i) => (
            <th key={head} scope="col" className={`py-1.5 font-normal ${i === 0 ? "text-left" : "pl-3 text-right"}`}>
              {head}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-tinta/12 border-y border-tinta/12">
        {rows.map(({ key, name, detail, value }) => (
          <tr key={key}>
            <th scope="row" className="py-2.5 text-left font-semibold wrap-anywhere">
              {name}
              <span className="block text-sm font-normal text-redup">{detail}</span>
            </th>
            <td className="py-2.5 pl-3 text-right tabular-nums">{value}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
