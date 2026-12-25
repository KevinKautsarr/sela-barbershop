create table public.shop_settings (
  id integer primary key default 1 check (id = 1),
  name text not null,
  address text not null,
  timezone text not null default 'Asia/Jakarta',
  open_time time not null,
  close_time time not null,
  is_open boolean not null default true,
  max_waiting integer not null default 30 check (max_waiting between 1 and 200),
  grace_minutes integer not null default 5 check (grace_minutes between 1 and 60),
  check (close_time > open_time)
);

create table public.services (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 60),
  duration_min integer not null check (duration_min between 5 and 240),
  price_idr integer not null check (price_idr between 0 and 10000000),
  is_active boolean not null default true,
  sort integer not null default 0
);

create table public.barbers (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 40),
  chair_no integer not null check (chair_no between 1 and 99),
  specialty text check (char_length(specialty) <= 60),
  photo_url text,
  status text not null default 'off' check (status in ('available', 'break', 'off')),
  commission_pct integer not null default 40 check (commission_pct between 0 and 100),
  is_active boolean not null default true
);

create table public.staff (
  user_id text primary key references public.auth_user (id) on delete cascade,
  role text not null check (role in ('owner', 'cashier', 'barber')),
  barber_id uuid unique references public.barbers (id),
  created_at timestamptz not null default now(),
  check ((role = 'barber') = (barber_id is not null))
);

create table public.daily_counters (
  service_date date primary key,
  last_number integer not null
);

create table public.tickets (
  id uuid primary key default gen_random_uuid(),
  token uuid not null unique default gen_random_uuid(),
  service_date date not null,
  number integer not null check (number > 0),
  customer_name text not null check (char_length(customer_name) between 1 and 40),
  phone text check (phone ~ '^628[0-9]{8,11}$'),
  note text check (char_length(note) <= 200),
  service_id uuid not null references public.services (id),
  -- Salinan saat nomor diambil, supaya perubahan daftar layanan tidak mengubah riwayat.
  service_name text not null,
  duration_min integer not null,
  price_idr integer not null,
  preferred_barber_id uuid references public.barbers (id),
  barber_id uuid references public.barbers (id),
  status text not null default 'waiting'
    check (status in ('waiting', 'called', 'serving', 'done', 'skipped', 'cancelled')),
  source text not null check (source in ('qr', 'staff')),
  device_id uuid,
  created_at timestamptz not null default now(),
  queued_at timestamptz not null default now(),
  called_at timestamptz,
  started_at timestamptz,
  finished_at timestamptz,
  unique (service_date, number),
  check (status not in ('called', 'serving', 'done') or barber_id is not null)
);

create unique index one_active_per_device on public.tickets (device_id)
  where device_id is not null and status in ('waiting', 'called', 'serving');
create unique index one_active_per_barber on public.tickets (barber_id)
  where status in ('called', 'serving');
-- Pelanggan diarahkan ke nomor kursi, jadi dua kapster aktif tidak boleh berbagi kursi.
create unique index one_active_barber_per_chair on public.barbers (chair_no) where is_active;
create index queue_order on public.tickets (service_date, status, queued_at, number);

-- Fungsi pembantu ------------------------------------------------------------

create function public.shop_today() returns date
language sql stable security definer set search_path = ''
as $$
  select (now() at time zone s.timezone)::date from public.shop_settings s where s.id = 1
$$;

/** Diisi server untuk satu transaksi saja; lihat asStaff(). */
create function public.current_user_id() returns text
language sql stable set search_path = ''
as $$
  select nullif(current_setting('app.user_id', true), '')
$$;

-- Menonaktifkan kapster berarti mencabut aksesnya juga.
create function public.staff_role() returns text
language sql stable security definer set search_path = ''
as $$
  select s.role from public.staff s
    left join public.barbers b on b.id = s.barber_id
   where s.user_id = (select public.current_user_id()) and (s.barber_id is null or b.is_active)
$$;

create function public.can_act_for(p_barber_id uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce(public.staff_role() in ('owner', 'cashier'), false) or exists (
    select 1 from public.staff s
    where s.user_id = (select public.current_user_id()) and s.barber_id = p_barber_id and public.staff_role() is not null
  )
$$;

grant execute on function public.shop_today(), public.staff_role(), public.can_act_for(uuid), public.current_user_id()
  to app_staff;

-- Hak akses ------------------------------------------------------------------

alter table public.shop_settings enable row level security;
alter table public.services enable row level security;
alter table public.barbers enable row level security;
alter table public.staff enable row level security;
alter table public.daily_counters enable row level security;
alter table public.tickets enable row level security;

grant select on public.shop_settings, public.services, public.barbers, public.staff, public.tickets
  to app_staff;
grant update on public.shop_settings to app_staff;
grant insert, update on public.services, public.barbers to app_staff;

create policy staff_read on public.shop_settings for select to app_staff
  using ((select public.staff_role()) is not null);
create policy staff_read on public.services for select to app_staff
  using ((select public.staff_role()) is not null);
create policy staff_read on public.barbers for select to app_staff
  using ((select public.staff_role()) is not null);
create policy staff_read on public.tickets for select to app_staff
  using ((select public.staff_role()) is not null);
create policy own_or_owner_read on public.staff for select to app_staff
  using ((select public.staff_role()) is not null
    and (user_id = (select public.current_user_id()) or (select public.staff_role()) = 'owner'));

create policy owner_update on public.shop_settings for update to app_staff
  using ((select public.staff_role()) = 'owner') with check ((select public.staff_role()) = 'owner');
create policy owner_insert on public.services for insert to app_staff
  with check ((select public.staff_role()) = 'owner');
create policy owner_update on public.services for update to app_staff
  using ((select public.staff_role()) = 'owner') with check ((select public.staff_role()) = 'owner');
create policy owner_insert on public.barbers for insert to app_staff
  with check ((select public.staff_role()) = 'owner');
create policy owner_update on public.barbers for update to app_staff
  using ((select public.staff_role()) = 'owner') with check ((select public.staff_role()) = 'owner');
