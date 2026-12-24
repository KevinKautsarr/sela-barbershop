import type { Metadata } from "next";
import { requireStaff } from "@/lib/auth";
import { createServerClient } from "@/lib/supabase/server";
import { EditableRow, type Column } from "../row";
import { saveBarberAction } from "./actions";

export const metadata: Metadata = { title: "Kapster" };

const columns: Column[] = [
  { name: "name", label: "Nama", width: "col-span-2 md:flex-1" },
  { name: "chair", label: "Kursi", numeric: true, width: "md:w-24" },
  { name: "specialty", label: "Keahlian", width: "md:flex-1" },
];

export default async function Page() {
  await requireStaff(["owner"]);
  const { data, error } = await (await createServerClient())
    .from("barbers")
    .select("id, name, chair_no, specialty, is_active")
    .order("is_active", { ascending: false })
    .order("chair_no");
  if (error) throw new Error(error.message);

  return (
    <>
      <h1 className="text-2xl font-semibold">Kapster</h1>
      <p className="mt-2 max-w-[65ch] text-redup">
        Kapster baru mulai dengan status Pulang. Kasir atau pemilik bisa memanggil untuk kapster yang belum punya akun.
      </p>
      <div className="mt-4 divide-y divide-tinta/12 border-y border-tinta/12">
        {data.map((b) => (
          <EditableRow
            key={b.id}
            title={b.name}
            columns={columns}
            values={{
              name: b.name,
              chair: String(b.chair_no),
              specialty: b.specialty ?? "",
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
        values={{ name: "", chair: "", specialty: "" }}
        action={saveBarberAction.bind(null, null)}
        submitLabel="Tambah"
        isNew
      />
    </>
  );
}
