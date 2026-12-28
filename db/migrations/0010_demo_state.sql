-- Penanda bahwa database ini boleh dikosongkan dan diisi data contoh.
-- Barisnya hanya dibuat oleh npm run demo:setup; di toko sungguhan tabel ini harus selalu kosong.
create table public.demo_state (
  id integer primary key check (id = 1),
  filled_at timestamptz not null,
  service_date date not null
);
alter table public.demo_state enable row level security;
