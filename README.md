# Sela Barbershop

**Potong rambut, tanpa nunggu di tempat.** Pelanggan scan QR, ambil nomor, lalu pergi dulu. Posisi antrean bergerak langsung di HP mereka, di panel kapster, dan di layar TV toko.

**[Coba langsung di sela-barbershop.vercel.app](https://sela-barbershop.vercel.app)**, termasuk [sisi kapster, kasir, dan pemilik](https://sela-barbershop.vercel.app/masuk) tanpa kata sandi.

> Sela adalah barbershop fiktif untuk portofolio. Harga, nama, dan alamat adalah contoh, dan fotonya ilustrasi buatan AI.

![Halaman depan dengan jumlah orang yang menunggu](docs/images/landing.png)

| Ambil nomor | Pantau giliran | Panel kapster |
|---|---|---|
| ![Form ambil nomor](docs/images/antre.png) | ![Halaman nomor pelanggan](docs/images/nomor.png) | ![Panel kapster dengan nomor yang dipanggil](docs/images/kapster.png) |

![Layar TV ruang tunggu](docs/images/tv.png)

![Daftar kapster dengan contoh potongannya](docs/images/kapster-landing.png)

| Kasir | Laporan pemilik |
|---|---|
| ![Kasir mencatat layanan dan produk dengan kembalian](docs/images/kasir.png) | ![Laporan tujuh hari dengan grafik, komisi, dan layanan terlaris](docs/images/laporan.png) |

## Masalah yang diselesaikan

Barbershop walk-in tidak memakai jam booking, jadi pelanggan harus duduk menunggu supaya tidak kehilangan giliran. Sela mempertahankan cara walk-in, tetapi menghapus keharusan menunggu di tempat.

- **Pelanggan** mengambil nomor tanpa akun, boleh memilih kapster, dan melihat perkiraan tunggu berupa rentang.
- **Kapster** punya satu tombol besar: panggil, mulai, selesai. "Selesai" yang salah tekan bisa diurungkan selama dua menit. Yang belum datang bisa dilewati lalu dimasukkan lagi.
- **Kasir** mendaftarkan pelanggan yang tidak membawa HP, lalu mencatat pembayaran tunai atau QRIS beserta produk yang dibeli.
- **Pemilik** melihat pendapatan dan komisi kapster, membatalkan transaksi, dan mengatur layanan, produk, stok, jam buka, serta poster QR.
- **Ulasan** hanya bisa ditulis dari nomor yang sudah selesai dilayani, satu kali, dan tampil tanpa nama.

## Cara kerjanya

```mermaid
flowchart LR
  A[HP pelanggan] & B[Panel kapster] -- Server Action --> N[Next.js]
  N -- fungsi SQL --> P[(Postgres)]
  T[Layar TV] -- tiap 5 detik --> N
  A & B -- tiap 5 detik --> N
```

**Aturan antrean ada di Postgres.** Dua kapster yang menekan "Panggil" bersamaan tidak boleh mendapat orang yang sama, dan ketukan ganda tidak boleh membuat dua nomor. Fungsi SQL dengan penguncian baris (`for update skip locked`) dan indeks unik parsial menjaminnya, siapa pun yang memanggil.

**Uang dicatat sekali atau tidak sama sekali.** Satu fungsi SQL memeriksa nomor, mengurangi stok, menghitung komisi, dan menyimpan transaksinya sekaligus.

- Setiap pembayaran membawa kunci unik. Ketukan ganda atau kiriman ulang saat sinyal putus mendapat transaksi yang sama, dan kunci yang sama dengan isi berbeda ditolak.
- Harga diambil dari database. Kalau totalnya berbeda dari yang dilihat kasir, transaksinya dibatalkan dan kasir diberi tahu.
- Harga dan persentase komisi disalin ke transaksi, jadi perubahan hari ini tidak mengubah laporan kemarin.
- Transaksi tidak pernah dihapus. Pembatalan menandainya, mengembalikan stok, dan membuat nomornya bisa dibayar lagi.

**Setiap layar mengambil snapshot tiap 5 detik**, bukan lewat koneksi realtime. Database gratis di Neon tertidur setelah 5 menit sepi, jadi server menyuruh layar melambat ke 10 menit saat toko tutup dan tidak ada nomor aktif. Nama, nomor WhatsApp, dan catatan pelanggan tidak pernah ada di snapshot publik atau TV. Kalau sambungan putus, layar menuliskan umur datanya.

**Aksi staf memakai role database yang lebih lemah.** Setiap aksi berjalan dalam satu transaksi dengan identitas staf itu, sehingga Row Level Security tetap memeriksa izinnya walau kode aplikasinya keliru.

**Perkiraan tunggu adalah rentang**, dihitung dengan mensimulasikan kapster yang siap, durasi layanan, dan pilihan kapster.

## Teknologi

Next.js 16, React 19, TypeScript, Tailwind CSS 4, PostgreSQL (Neon), Better Auth, Zod, Vitest, Playwright, axe.

## Menjalankan di komputer sendiri

Butuh Node.js 22 ke atas dan Docker.

```bash
npm ci
npm run setup:env
npm run db:up
npm run db:reset
npm run dev
```

`setup:env` menulis `.env.development.local`, termasuk kata sandi acak untuk akun contoh (`SEED_STAFF_PASSWORD`). Akunnya: `owner`, `kasir`, `rian`, `bayu`, dan `dimas`, semuanya `@sela.test`.

| Alamat | Untuk |
|---|---|
| `/` | Halaman depan |
| `/antre` | Ambil nomor (tujuan QR) |
| `/tv` | Layar ruang tunggu |
| `/kapster` | Panel kapster |
| `/kasir` | Pembayaran, untuk kasir dan pemilik |
| `/kelola` | Laporan dan pengaturan pemilik |

`npm run demo:day` mengisi antrean dan penjualan lokal seperti minggu yang ramai. Perintah ini menghapus nomor, transaksi, dan ulasan yang ada dan menolak database selain lokal.

## Memakai Neon

```bash
neon link
neon deploy                    # mengisi DATABASE_URL di .env.local
npm run db:migrate -- --neon
npm run seed:staff -- --neon   # butuh BETTER_AUTH_SECRET dan SEED_STAFF_PASSWORD di .env.local
```

`npm run dev` dan semua tes selalu memakai database Docker. Build produksi (`npm run build && npm start`) memakai alamat di `.env.local`.

## Mode demo

Situs yang online adalah demo: di halaman masuk, pengunjung memilih peran tanpa kata sandi, lalu memanggil nomor, mencatat pembayaran, dan membaca laporan.

- Data contoh diisi ulang saat seseorang masuk dan isinya sudah berumur satu jam.
- Masuk tanpa kata sandi dan pengisian ulang hanya berjalan jika `DEMO_MODE=1` **dan** databasenya ditandai oleh `demo:setup`. Database yang tidak ditandai tidak bisa dibuka atau dikosongkan lewat jalan ini.
- Kontak tidak diminta maupun disimpan, dan katalog toko hanya bisa dilihat.
- Isi yang ditinggal lebih dari dua jam membuat layar melambat, supaya tab yang lupa ditutup tidak menghabiskan jatah Neon.

```bash
npm run demo:setup -- --neon   # mengisi data contoh; menolak database yang sudah berisi nomor sungguhan
```

Untuk toko sungguhan, kosongkan `DEMO_MODE` di `.env.production` dan pakai database baru tanpa `demo:setup`.

## Tes

```bash
npm run test:unit   # logika dan komponen
npm run test:db     # aturan antrean dan uang, balapan, dan hak akses di Postgres
npm run test:e2e    # alur di browser, termasuk pemeriksaan axe
```

`test:db` dan `test:e2e` memakai database lokal yang sama dan mengosongkan antrean dan penjualan, jadi jalankan bergantian.

## Batasan yang disadari

- Siapa pun yang punya tautan bisa mengambil nomor dari jauh, dan menghapus cookie melewati batas satu nomor per HP. Penahannya kapasitas maksimum dan tombol "Belum datang".
- Tidak ada pemberitahuan kalau halaman nomor ditutup. Halamannya mengatakan itu dengan jelas.
- Satu cabang saja, dan akun staf dibuat lewat skrip.
- QRIS dicatat, bukan diproses: kasir memeriksa pembayaran di aplikasi QRIS toko.
- Booking jam, pembayaran online, dan WhatsApp otomatis belum ada.
