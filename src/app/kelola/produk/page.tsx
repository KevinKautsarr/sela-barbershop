import type { Metadata } from "next";
import { requireStaff } from "@/lib/auth";
import { asStaff } from "@/lib/db";
import { formatIdr } from "@/lib/format";
import { EditableRow, type Column } from "../row";
import { addProductAction, saveProductAction } from "./actions";
import { StockForm } from "./stock-form";

export const metadata: Metadata = { title: "Produk" };

const columns: Column[] = [
  { name: "name", label: "Nama", width: "col-span-2 md:flex-1" },
  { name: "price", label: "Harga", suffix: "rupiah", numeric: true, width: "md:w-44" },
];
const newColumns: Column[] = [...columns, { name: "stock", label: "Stok", numeric: true, width: "md:w-24" }];

export default async function Page() {
  const { userId } = await requireStaff(["owner"]);
  const data = await asStaff(userId, (q) =>
    q<{ id: string; name: string; price_idr: number; stock: number; is_active: boolean }>(
      "select id, name, price_idr, stock, is_active from public.products order by is_active desc, sort, name",
    ),
  );

  return (
    <>
      <h1 className="text-2xl font-semibold">Produk</h1>
      <p className="mt-2 max-w-[65ch] text-redup">
        Stok berkurang sendiri saat kasir mencatat penjualan. Produk yang tidak aktif hilang dari kasir, riwayatnya tetap ada.
      </p>
      <div className="mt-4 divide-y divide-tinta/12 border-y border-tinta/12">
        {data.map((p, i) => (
          <div key={p.id}>
            <EditableRow
              first={i === 0}
              title={p.name}
              summary={`${formatIdr(p.price_idr)}${p.is_active ? "" : ", tidak aktif"}`}
              columns={columns}
              values={{ name: p.name, price: formatIdr(p.price_idr).replace("Rp", ""), active: p.is_active ? "on" : "" }}
              action={saveProductAction.bind(null, p.id)}
              submitLabel="Simpan"
            />
            <StockForm id={p.id} name={p.name} stock={p.stock} />
          </div>
        ))}
      </div>
      <h2 className="mt-10 text-lg font-semibold">Tambah produk</h2>
      <EditableRow
        title="Produk baru"
        columns={newColumns}
        values={{ name: "", price: "", stock: "" }}
        action={addProductAction}
        submitLabel="Tambah"
        isNew
      />
    </>
  );
}
