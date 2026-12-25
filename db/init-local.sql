-- Hanya di Docker. Pemiliknya bukan superuser, sama seperti di Neon.
create role sela login createrole createdb password 'sela-lokal';
create database sela owner sela;
