-- Pelanggan diarahkan ke nomor kursi, jadi dua kapster aktif tidak boleh berbagi kursi.
create unique index one_active_barber_per_chair on public.barbers (chair_no) where is_active;
