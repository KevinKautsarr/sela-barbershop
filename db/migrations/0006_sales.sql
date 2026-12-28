create table public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 60),
  price_idr integer not null check (price_idr between 0 and 10000000),
  stock integer not null default 0 check (stock >= 0),
  is_active boolean not null default true,
  sort integer not null default 0
);

create table public.sales (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid references public.tickets (id),
  -- Tanggal toko saat dibayar, bukan saat nomornya diambil.
  service_date date not null,
  method text not null check (method in ('cash', 'qris')),
  total_idr integer not null check (total_idr >= 0),
  cash_received_idr integer,
  cashier_id text not null references public.staff (user_id),
  idempotency_key uuid not null unique,
  -- Isi permintaan yang sudah dirapikan, untuk membedakan kiriman ulang dari transaksi lain.
  request jsonb not null,
  created_at timestamptz not null default now(),
  voided_at timestamptz,
  check ((method = 'cash') = (cash_received_idr is not null)),
  check (cash_received_idr >= total_idr)
);
create unique index one_paid_sale_per_ticket on public.sales (ticket_id)
  where ticket_id is not null and voided_at is null;
create index sales_by_date on public.sales (service_date);

create table public.sale_items (
  id uuid primary key default gen_random_uuid(),
  sale_id uuid not null references public.sales (id),
  kind text not null check (kind in ('service', 'product')),
  product_id uuid references public.products (id),
  -- Salinan saat dibayar, supaya perubahan harga dan komisi tidak mengubah riwayat.
  name text not null,
  qty integer not null check (qty > 0),
  unit_price_idr integer not null check (unit_price_idr >= 0),
  barber_id uuid references public.barbers (id),
  commission_pct integer not null default 0 check (commission_pct between 0 and 100),
  commission_idr integer not null default 0 check (commission_idr >= 0),
  check ((kind = 'product') = (product_id is not null)),
  check ((kind = 'service') = (barber_id is not null))
);
create index sale_items_by_sale on public.sale_items (sale_id);

-- Di sini, bukan di seed: seed tidak dijalankan lagi pada database yang sudah terisi.
insert into public.products (id, name, price_idr, stock, sort) values
  ('30000000-0000-4000-8000-000000000001', 'Pomade', 85000, 10, 1),
  ('30000000-0000-4000-8000-000000000002', 'Hair tonic', 60000, 10, 2),
  ('30000000-0000-4000-8000-000000000003', 'Clay', 95000, 10, 3);

-- Hak akses ------------------------------------------------------------------

alter table public.products enable row level security;
alter table public.sales enable row level security;
alter table public.sale_items enable row level security;

grant select on public.products, public.sales, public.sale_items to app_staff;
grant insert on public.products to app_staff;
-- Tanpa stock: menyimpan formulir lama tidak boleh menimpa stok yang baru terjual.
grant update (name, price_idr, is_active, sort) on public.products to app_staff;

create policy staff_read on public.products for select to app_staff
  using ((select public.staff_role()) is not null);
create policy owner_insert on public.products for insert to app_staff
  with check ((select public.staff_role()) = 'owner');
create policy owner_update on public.products for update to app_staff
  using ((select public.staff_role()) = 'owner') with check ((select public.staff_role()) = 'owner');
create policy cashier_read on public.sales for select to app_staff
  using ((select public.staff_role()) in ('owner', 'cashier'));
create policy cashier_read on public.sale_items for select to app_staff
  using ((select public.staff_role()) in ('owner', 'cashier'));

-- Pembayaran -----------------------------------------------------------------

create function public.checkout(
  p_ticket_id uuid,
  p_products jsonb,
  p_method text,
  p_cash_received integer,
  p_idempotency_key uuid
) returns setof public.sales
language plpgsql security definer set search_path = ''
as $$
declare
  v_lines jsonb;
  v_request jsonb;
  v_sale public.sales;
  v_ticket public.tickets;
  v_product public.products;
  v_line record;
  v_pct integer;
  v_total integer := 0;
begin
  if public.staff_role() is null or public.staff_role() not in ('owner', 'cashier') then
    raise exception 'NOT_STAFF';
  end if;

  if exists (
    select 1 from jsonb_to_recordset(p_products) as x(product_id uuid, qty integer)
     where x.product_id is null or x.qty is null or x.qty not between 1 and 100
  ) then
    raise exception 'INVALID_ITEM';
  end if;
  -- Produk yang sama digabung. Urutannya tetap, supaya dua pembayaran tidak saling mengunci stok.
  select coalesce(jsonb_agg(jsonb_build_object('product_id', t.product_id, 'qty', t.qty) order by t.product_id), '[]')
    into v_lines
    from (select x.product_id, sum(x.qty) as qty
            from jsonb_to_recordset(p_products) as x(product_id uuid, qty integer)
           group by x.product_id) t;
  v_request := jsonb_build_object(
    'ticket_id', p_ticket_id,
    'products', v_lines,
    'method', p_method,
    'cash_received', case when p_method = 'cash' then p_cash_received end
  );

  -- Kiriman ulang menunggu yang pertama selesai, lalu mendapat transaksi yang sama.
  perform pg_advisory_xact_lock(hashtextextended(p_idempotency_key::text, 0));
  select * into v_sale from public.sales where idempotency_key = p_idempotency_key;
  if found then
    if v_sale.request <> v_request then
      raise exception 'KEY_REUSED';
    end if;
    return next v_sale;
    return;
  end if;

  if p_ticket_id is null and jsonb_array_length(v_lines) = 0 then
    raise exception 'EMPTY_SALE';
  end if;

  if p_ticket_id is not null then
    select * into v_ticket from public.tickets where id = p_ticket_id for update;
    if not found then
      raise exception 'NOT_FOUND';
    end if;
    if v_ticket.status <> 'done' then
      raise exception 'NOT_PAYABLE';
    end if;
    if exists (select 1 from public.sales where ticket_id = p_ticket_id and voided_at is null) then
      raise exception 'ALREADY_PAID';
    end if;
    v_total := v_ticket.price_idr;
  end if;

  -- Totalnya baru diketahui setelah stok dikunci; kegagalan membatalkan semuanya.
  insert into public.sales (ticket_id, service_date, method, total_idr, cash_received_idr, cashier_id, idempotency_key, request)
  values (p_ticket_id, public.shop_today(), p_method, 0, case when p_method = 'cash' then coalesce(p_cash_received, 0) end,
    public.current_user_id(), p_idempotency_key, v_request)
  returning * into v_sale;

  if p_ticket_id is not null then
    select commission_pct into v_pct from public.barbers where id = v_ticket.barber_id;
    insert into public.sale_items (sale_id, kind, name, qty, unit_price_idr, barber_id, commission_pct, commission_idr)
    values (v_sale.id, 'service', v_ticket.service_name, 1, v_ticket.price_idr, v_ticket.barber_id, v_pct,
      round(v_ticket.price_idr * v_pct / 100.0)::integer);
  end if;

  for v_line in
    select x.product_id, x.qty from jsonb_to_recordset(v_lines) as x(product_id uuid, qty integer) order by x.product_id
  loop
    select * into v_product from public.products where id = v_line.product_id for update;
    if not found or not v_product.is_active then
      raise exception 'INVALID_ITEM';
    end if;
    if v_product.stock < v_line.qty then
      raise exception 'OUT_OF_STOCK';
    end if;
    update public.products set stock = stock - v_line.qty where id = v_product.id;
    insert into public.sale_items (sale_id, kind, product_id, name, qty, unit_price_idr)
    values (v_sale.id, 'product', v_product.id, v_product.name, v_line.qty, v_product.price_idr);
    v_total := v_total + v_product.price_idr * v_line.qty;
  end loop;

  if p_method = 'cash' and coalesce(p_cash_received, 0) < v_total then
    raise exception 'CASH_TOO_LOW';
  end if;
  return query update public.sales set total_idr = v_total where id = v_sale.id returning *;
end
$$;

create function public.void_sale(p_sale_id uuid) returns setof public.sales
language plpgsql security definer set search_path = ''
as $$
declare
  v_sale public.sales;
  v_item record;
begin
  if public.staff_role() is distinct from 'owner' then
    raise exception 'NOT_STAFF';
  end if;
  select * into v_sale from public.sales where id = p_sale_id for update;
  if not found then
    raise exception 'NOT_FOUND';
  end if;
  -- Ketukan kedua tidak mengembalikan stok dua kali.
  if v_sale.voided_at is not null then
    return next v_sale;
    return;
  end if;
  for v_item in
    select product_id, qty from public.sale_items where sale_id = p_sale_id and kind = 'product' order by product_id
  loop
    update public.products set stock = stock + v_item.qty where id = v_item.product_id;
  end loop;
  return query update public.sales set voided_at = clock_timestamp() where id = p_sale_id returning *;
end
$$;

grant execute on function public.checkout(uuid, jsonb, text, integer, uuid), public.void_sale(uuid) to app_staff;

-- Nomor yang sudah dibayar tidak bisa diurungkan ------------------------------

create or replace function public.transition_ticket(p_ticket_id uuid, p_action text) returns setof public.tickets
language plpgsql security definer set search_path = ''
as $$
declare
  v_ticket public.tickets;
  v_status text;
  v_constraint text;
begin
  if public.staff_role() is null then
    raise exception 'NOT_STAFF';
  end if;

  select * into v_ticket from public.tickets where id = p_ticket_id for update;
  if not found then
    raise exception 'NOT_FOUND';
  end if;

  v_status := case
    when p_action = 'start' and v_ticket.status = 'called' then 'serving'
    when p_action = 'finish' and v_ticket.status = 'serving' then 'done'
    when p_action = 'reopen' and v_ticket.status = 'done' and v_ticket.service_date = public.shop_today()
      and v_ticket.finished_at > clock_timestamp() - interval '2 minutes' then 'serving'
    when p_action = 'skip' and v_ticket.status = 'called' then 'skipped'
    when p_action = 'return' and v_ticket.status = 'called' then 'waiting'
    when p_action = 'requeue' and v_ticket.status = 'skipped'
      and v_ticket.service_date = public.shop_today() then 'waiting'
    -- Pelanggan tanpa HP tidak bisa pindah kapster atau batal sendiri.
    when p_action = 'release' and v_ticket.status = 'waiting' then 'waiting'
    when p_action = 'cancel' and v_ticket.status = 'waiting' then 'cancelled'
  end;
  if v_status is null then
    raise exception 'INVALID_TRANSITION';
  end if;

  -- Nomor yang belum dipegang siapa pun boleh diurus semua staf; sisanya milik kapster yang memanggil.
  if v_ticket.status not in ('waiting', 'skipped') and not public.can_act_for(v_ticket.barber_id) then
    raise exception 'NOT_STAFF';
  end if;

  -- checkout mengunci baris nomor yang sama, jadi keduanya tidak bisa berhasil bersamaan.
  if p_action = 'reopen'
    and exists (select 1 from public.sales where ticket_id = v_ticket.id and voided_at is null) then
    raise exception 'ALREADY_PAID';
  end if;

  return query
    update public.tickets set
      status = v_status,
      barber_id = case when v_status = 'waiting' then null else barber_id end,
      preferred_barber_id = case when p_action = 'release' then null else preferred_barber_id end,
      called_at = case when v_status = 'waiting' then null else called_at end,
      queued_at = case when p_action = 'requeue' then clock_timestamp() else queued_at end,
      started_at = case when p_action = 'start' then clock_timestamp() else started_at end,
      finished_at = case when p_action = 'finish' then clock_timestamp() when p_action = 'reopen' then null else finished_at end
    where id = v_ticket.id
    returning *;
exception
  when unique_violation then
    get stacked diagnostics v_constraint = constraint_name;
    if v_constraint = 'one_active_per_barber' then
      raise exception 'BARBER_BUSY';
    end if;
    -- Pelanggan yang dikembalikan sudah mengambil nomor baru dari perangkat yang sama.
    raise exception 'ALREADY_QUEUED';
end
$$;
