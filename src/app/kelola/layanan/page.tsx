import type { Metadata } from "next";
import { requireStaff } from "@/lib/auth";
import { formatIdr } from "@/lib/format";
import { asStaff } from "@/lib/db";
import { EditableRow, type Column } from "../row";
import { saveServiceAction } from "./actions";

export const metadata: Metadata = { title: "Layanan" };

const columns: Column[] = [
  { name: "name", label: "Nama", width: "col-span-2 md:flex-1" },
  { name: "duration", label: "Durasi", suffix: "menit", numeric: true, width: "md:w-32" },
  { name: "price", label: "Harga", suffix: "rupiah", numeric: true, width: "md:w-44" },
];

export default async function Page() {
  const { userId } = await requireStaff(["owner"]);
  const data = await asStaff(userId, (q) =>
    q<{ id: string; name: string; duration_min: number; price_idr: number; is_active: boolean }>(
      "select id, name, duration_min, price_idr, is_active from public.services order by sort",
    ),
  );

  return (
    <>
      <h1 className="text-2xl font-semibold">Layanan</h1>
      <p className="mt-2 max-w-[65ch] text-redup">
        Harga baru berlaku untuk nomor yang diambil setelah disimpan. Layanan yang tidak aktif hilang dari pilihan
        pelanggan, riwayatnya tetap ada.
      </p>
      <div className="mt-4 divide-y divide-tinta/12 border-y border-tinta/12">
        {data.map((s, i) => (
          <EditableRow
            key={s.id}
            first={i === 0}
            title={s.name}
            summary={`${s.duration_min} menit, ${formatIdr(s.price_idr)}${s.is_active ? "" : ", tidak aktif"}`}
            columns={columns}
            values={{
              name: s.name,
              duration: String(s.duration_min),
              price: formatIdr(s.price_idr).replace("Rp", ""),
              active: s.is_active ? "on" : "",
            }}
            action={saveServiceAction.bind(null, s.id)}
            submitLabel="Simpan"
          />
        ))}
      </div>
      <h2 className="mt-10 text-lg font-semibold">Tambah layanan</h2>
      <EditableRow
        title="Layanan baru"
        columns={columns}
        values={{ name: "", duration: "", price: "" }}
        action={saveServiceAction.bind(null, null)}
        submitLabel="Tambah"
        isNew
      />
    </>
  );
}
