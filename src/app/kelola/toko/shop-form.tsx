"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/button";
import { Field } from "@/components/field";
import { queueErrorMessage } from "@/lib/queue/errors";
import { useEditor } from "../use-editor";
import { saveShopAction, setOpenAction } from "./actions";

export function OpenSwitch({ isOpen }: { isOpen: boolean }) {
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  return (
    <section
      aria-label="Buka atau tutup antrean"
      className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-panel border border-tepi bg-garis p-5"
    >
      <div>
        <p className="text-lg font-semibold">{isOpen ? "Antrean dibuka" : "Antrean ditutup"}</p>
        <p className="mt-1 max-w-[55ch] text-redup">
          {isOpen
            ? "Pelanggan bisa mengambil nomor pada jam buka."
            : "Tidak ada yang bisa mengambil nomor. Yang sudah mengantre tetap dilayani."}
        </p>
        {error && (
          <p role="alert" className="mt-2 font-semibold text-merah">
            {error}
          </p>
        )}
      </div>
      <Button
        variant={isOpen ? "bahaya" : "utama"}
        pending={pending}
        onClick={() =>
          startTransition(async () => {
            const result = await setOpenAction(!isOpen).catch(() => ({ formError: queueErrorMessage("UNKNOWN") }));
            setError(result.formError);
          })
        }
      >
        {isOpen ? "Tutup antrean" : "Buka antrean"}
      </Button>
    </section>
  );
}

type Values = { name: string; address: string; open: string; close: string; maxWaiting: string; grace: string };

export function ShopForm({ saved }: { saved: Values }) {
  const { form, values, errors, state, pending, dirty, set, submit } = useEditor(saved, saveShopAction);
  const input = (name: keyof Values, label: string, type: "text" | "time" | "number" = "text", hint?: string) => (
    <Field label={label} hint={hint} error={errors[name]}>
      {(props) => (
        <input
          {...props}
          type={type === "number" ? "text" : type}
          inputMode={type === "number" ? "numeric" : undefined}
          value={values[name]}
          onChange={(e) => set(name, e.target.value)}
        />
      )}
    </Field>
  );
  return (
    <form ref={form} onSubmit={submit} noValidate className="mt-8 grid max-w-2xl gap-5">
      {input("name", "Nama toko")}
      {input("address", "Alamat")}
      <div className="grid items-start gap-5 sm:grid-cols-2">
        {input("open", "Jam buka", "time")}
        {input("close", "Jam tutup", "time")}
        {input("maxWaiting", "Paling banyak menunggu", "number", "Setelah penuh, pelanggan baru diminta kembali nanti.")}
        {input("grace", "Batas menunggu panggilan", "number", "Menit sebelum panel menandai pelanggan belum datang.")}
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" disabled={!dirty} pending={pending}>
          Simpan
        </Button>
        <p role="status" className="text-sm font-semibold text-lapangan">
          {state.saved && !dirty ? "Tersimpan" : ""}
        </p>
      </div>
      {state.formError && (
        <p role="alert" className="font-semibold text-merah">
          {state.formError}
        </p>
      )}
    </form>
  );
}
