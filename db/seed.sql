-- Data contoh. Semua nama, harga, dan alamat fiktif.
insert into public.shop_settings (id, name, address, open_time, close_time)
values (1, 'Sela Barbershop', 'Jl. Contoh No. 11, Jakarta', '10:00', '21:00');

insert into public.services (id, name, duration_min, price_idr, sort) values
  ('10000000-0000-4000-8000-000000000001', 'Potong', 30, 45000, 1),
  ('10000000-0000-4000-8000-000000000002', 'Potong + cuci', 40, 55000, 2),
  ('10000000-0000-4000-8000-000000000003', 'Cukur jenggot', 15, 25000, 3),
  ('10000000-0000-4000-8000-000000000004', 'Potong + jenggot', 45, 65000, 4);

insert into public.barbers (id, name, chair_no, specialty, status) values
  ('20000000-0000-4000-8000-000000000001', 'Rian', 1, 'Fade', 'available'),
  ('20000000-0000-4000-8000-000000000002', 'Bayu', 2, 'Potongan klasik', 'available'),
  ('20000000-0000-4000-8000-000000000003', 'Dimas', 3, 'Rambut keriting', 'available');
