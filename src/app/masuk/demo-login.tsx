"use client";

import { useActionState } from "react";
import { Button } from "@/components/button";
import { demoLoginAction } from "./actions";

const roles = [
  { role: "owner", name: "pemilik", detail: "Laporan, komisi, stok, dan ulasan." },
  { role: "cashier", name: "kasir", detail: "Mencatat pembayaran tunai atau QRIS." },
  { role: "barber", name: "kapster", detail: "Memanggil dan melayani nomor antrean." },
];

export function DemoLogin() {
  const [state, action, pending] = useActionState(demoLoginAction, {});
  return (
    <form action={action} className="mt-5">
      <ul className="divide-y divide-tinta/12 border-y border-tinta/12">
        {roles.map(({ role, name, detail }) => (
          <li key={role} className="grid grid-cols-1 gap-3 py-5">
            <p>{detail}</p>
            <Button type="submit" name="role" value={role} size="lg" pending={pending}>
              Masuk sebagai {name}
            </Button>
          </li>
        ))}
      </ul>
      {state.error && (
        <p role="alert" className="mt-4 font-semibold text-merah">
          {state.error}
        </p>
      )}
    </form>
  );
}
