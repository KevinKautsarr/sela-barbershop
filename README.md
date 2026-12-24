# Sela Barbershop

**Potong rambut, tanpa nunggu di tempat.** Pelanggan scan QR, ambil nomor, lalu pergi dulu. Posisi antrean bergerak langsung di HP mereka, di panel kapster, dan di layar TV toko.

> Sela adalah barbershop fiktif untuk portofolio. Harga, nama, dan alamat adalah contoh.

![Halaman depan dengan jumlah orang yang menunggu](docs/images/landing.png)

| Ambil nomor | Pantau giliran | Panel kapster |
|---|---|---|
| ![Form ambil nomor](docs/images/antre.png) | ![Halaman nomor pelanggan](docs/images/nomor.png) | ![Panel kapster dengan nomor yang dipanggil](docs/images/kapster.png) |

![Layar TV ruang tunggu](docs/images/tv.png)

## Masalah yang diselesaikan

Barbershop walk-in tidak memakai jam booking, jadi pelanggan harus duduk menunggu supaya tidak kehilangan giliran. Sela mempertahankan cara walk-in, tetapi menghapus keharusan menunggu di tempat.

- **Pelanggan** mengambil nomor tanpa akun, boleh memilih kapster, dan melihat perkiraan tunggu berupa rentang.
- **Kapster** punya satu tombol besar: panggil, mulai, selesai. Yang belum datang bisa dilewati lalu dimasukkan lagi.
- **Kasir** bisa mendaftarkan pelanggan yang tidak membawa HP.
- **Pemilik** mengatur layanan, harga, kursi, jam buka, dan mencetak poster QR.

## Cara kerjanya

```mermaid
flowchart LR
  A[HP pelanggan] & B[Panel kapster] -- Server Action --> N[Next.js]
  N -- fungsi SQL --> P[(Postgres)]
  P -- sinyal 'changed' --> R[Supabase Realtime]
  R -. tanpa data .-> A & B & T[Layar TV]
  A & B & T -- ambil snapshot --> N
```

**Aturan antrean ada di Postgres.** Dua kapster yang menekan "Panggil" bersamaan tidak boleh mendapat orang yang sama, dan ketukan ganda tidak boleh membuat dua nomor. Fungsi SQL dengan penguncian baris (`for update skip locked`) dan indeks unik parsial menjaminnya, siapa pun yang memanggil.

**Realtime hanya mengirim sinyal.** Kanalnya publik, jadi isinya kosong: setiap layar mengambil snapshot sendiri lewat API. Nama, nomor WhatsApp, dan catatan pelanggan tidak pernah lewat kanal itu atau tampil di TV. Kalau sambungan putus, layar beralih ke pengambilan berkala dan menuliskan umur datanya.

**Perkiraan tunggu adalah rentang**, dihitung dengan mensimulasikan kapster yang siap, durasi layanan, dan pilihan kapster.

## Teknologi

Next.js 16, React 19, TypeScript, Tailwind CSS 4, Supabase (Postgres, Auth, Realtime), Zod, Vitest, Playwright, axe.

## Menjalankan di komputer sendiri

Butuh Node.js 22 ke atas dan Docker.

```bash
npm ci
npx supabase start
npm run setup:env
npm run seed:staff
npm run dev
```

`setup:env` menulis `.env.local`, termasuk kata sandi acak untuk akun contoh (`SEED_STAFF_PASSWORD`). Akunnya: `owner`, `kasir`, `rian`, `bayu`, dan `dimas`, semuanya `@sela.test`.

| Alamat | Untuk |
|---|---|
| `/` | Halaman depan |
| `/antre` | Ambil nomor (tujuan QR) |
| `/tv` | Layar ruang tunggu |
| `/kapster` | Panel kapster dan kasir |
| `/kelola` | Pengaturan pemilik |

`npm run demo:day` mengisi antrean lokal seperti hari yang ramai. Perintah ini menghapus nomor yang ada dan menolak database selain lokal.

## Tes

```bash
npm run test:unit   # logika dan komponen
npm run test:db     # aturan antrean, balapan, dan hak akses di Postgres
npm run test:e2e    # alur di browser, termasuk pemeriksaan axe
```

`test:db` dan `test:e2e` memakai database lokal yang sama dan mengosongkan antrean, jadi jalankan bergantian.

## Batasan yang disadari

- Siapa pun yang punya tautan bisa mengambil nomor dari jauh, dan menghapus cookie melewati batas satu nomor per HP. Penahannya kapasitas maksimum dan tombol "Belum datang".
- Tidak ada pemberitahuan kalau halaman nomor ditutup. Halamannya mengatakan itu dengan jelas.
- Satu cabang saja, dan akun staf dibuat lewat skrip.
- Booking jam, pembayaran online, dan WhatsApp otomatis belum ada.
