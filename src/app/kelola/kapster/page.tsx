import type { Metadata } from "next";
import { requireStaff } from "@/lib/auth";
import { asStaff } from "@/lib/db";
import { EditableRow, type Column } from "../row";
import { saveBarberAction } from "./actions";

export const metadata: Metadata = { title: "Kapster" };

const columns: Column[] = [
  { name: "name", label: "Nama", width: "col-span-2 md:flex-1" },
  { name: "chair", label: "Kursi", numeric: true, width: "md:w-24" },
  { name: "specialty", label: "Keahlian", width: "md:flex-1" },
  { name: "commission", label: "Komisi", suffix: "%", numeric: true, width: "md:w-28" },
];

export default async function Page() {
  const { userId } = await requireStaff(["owner"]);
  const data = await asStaff(userId, (q) =>
    q<{ id: string; name: string; chair_no: number; specialty: string | null; commission_pct: number; is_active: boolean }>(
      "select id, name, chair_no, specialty, commission_pct, is_active from public.barbers order by is_active desc, chair_no",
    ),
  );

  return (
    <>
      <h1 className="text-2xl font-semibold">Kapster</h1>
      <p className="mt-2 max-w-[65ch] text-redup">
        Kapster baru mulai dengan status Pulang. Kasir atau pemilik bisa memanggil untuk kapster yang belum punya akun. Komisi baru berlaku untuk pembayaran setelah disimpan.
      </p>
      <div className="mt-4 divide-y divide-tinta/12 border-y border-tinta/12">
        {data.map((b, i) => (
          <EditableRow
            key={b.id}
            first={i === 0}
            title={b.name}
            summary={[`Kursi ${b.chair_no}`, b.specialty, `komisi ${b.commission_pct}%`, !b.is_active && "tidak aktif"].filter(Boolean).join(", ")}
            columns={columns}
            values={{
              name: b.name,
              chair: String(b.chair_no),
              specialty: b.specialty ?? "",
              commission: String(b.commission_pct),
              active: b.is_active ? "on" : "",
            }}
            action={saveBarberAction.bind(null, b.id)}
            submitLabel="Simpan"
          />
        ))}
      </div>
      <h2 className="mt-10 text-lg font-semibold">Tambah kapster</h2>
      <EditableRow
        title="Kapster baru"
        columns={columns}
        values={{ name: "", chair: "", specialty: "", commission: "40" }}
        action={saveBarberAction.bind(null, null)}
        submitLabel="Tambah"
        isNew
      />
    </>
  );
}
