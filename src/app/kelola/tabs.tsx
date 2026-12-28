"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const tabs = [
  { href: "/kelola/laporan", label: "Laporan" },
  { href: "/kelola/layanan", label: "Layanan" },
  { href: "/kelola/produk", label: "Produk" },
  { href: "/kelola/kapster", label: "Kapster" },
  { href: "/kelola/ulasan", label: "Ulasan" },
  { href: "/kelola/toko", label: "Toko" },
  { href: "/kelola/qr", label: "QR" },
];

export function Tabs() {
  const path = usePathname();
  return (
    <nav aria-label="Pengaturan" className="border-b border-tinta/12 bg-garis print:hidden">
      <ul className="mx-auto flex max-w-5xl flex-wrap gap-x-6 px-5">
        {tabs.map(({ href, label }) => (
          <li key={href}>
            <Link
              href={href}
              aria-current={path === href ? "page" : undefined}
              className="flex min-h-12 items-center border-b-2 border-transparent font-semibold text-redup hover:text-tinta aria-[current=page]:border-lapangan aria-[current=page]:text-tinta"
            >
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
