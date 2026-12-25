-- Fungsi untuk pelanggan. Sengaja tanpa grant: hanya server yang boleh memanggilnya.
create function public.close_stale_tickets() returns void
language sql security definer set search_path = ''
as $$
  update public.tickets set status = 'cancelled'
   where service_date < public.shop_today() and status in ('waiting', 'called', 'serving');
  update public.tickets set phone = null, note = null
   where service_date < public.shop_today() - 30 and (phone is not null or note is not null);
$$;

create function public.take_ticket(
  p_name text,
  p_service_id uuid,
  p_barber_id uuid,
  p_device_id uuid,
  p_source text,
  p_phone text,
  p_note text
) returns setof public.tickets
language plpgsql security definer set search_path = ''
as $$
declare
  v_today date := public.shop_today();
  v_name text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
  v_number integer;
  v_shop public.shop_settings;
  v_service public.services;
  v_now time;
begin
  -- Harus ada minimal satu karakter yang terlihat; spasi tanpa lebar dan sejenisnya tidak dihitung.
  if char_length(v_name) not between 1 and 40
    or v_name !~ '[^\s\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180f\u200b-\u200f\u2028-\u202e\u2060-\u206f\u2800\u3164\ufe00-\ufe0f\ufeff\uffa0]' then
    raise exception 'INVALID_NAME';
  end if;

  perform public.close_stale_tickets();

  -- Kunci baris hari ini lebih dulu: semua pengambilan nomor bergiliran di sini,
  -- sehingga hitungan kapasitas di bawah selalu benar.
  insert into public.daily_counters as c (service_date, last_number) values (v_today, 1)
    on conflict (service_date) do update set last_number = c.last_number + 1
    returning c.last_number into v_number;

  -- Sebelum pemeriksaan toko: kiriman ulang harus sampai ke nomornya sendiri
  -- walau toko sudah penuh atau tutup sejak kiriman pertama.
  if exists (select 1 from public.tickets
              where device_id = p_device_id and status in ('waiting', 'called', 'serving')) then
    raise exception 'ALREADY_QUEUED';
  end if;

  if p_source = 'qr' then
    select * into v_shop from public.shop_settings where id = 1;
    v_now := (now() at time zone v_shop.timezone)::time;
    if not v_shop.is_open or v_now < v_shop.open_time or v_now >= v_shop.close_time then
      raise exception 'SHOP_CLOSED';
    end if;
    if (select count(*) from public.tickets
         where service_date = v_today and status = 'waiting') >= v_shop.max_waiting then
      raise exception 'QUEUE_FULL';
    end if;
  end if;

  select * into v_service from public.services where id = p_service_id and is_active;
  if not found then
    raise exception 'SERVICE_UNAVAILABLE';
  end if;

  if p_barber_id is not null and not exists (
    select 1 from public.barbers where id = p_barber_id and is_active and status = 'available'
  ) then
    raise exception 'BARBER_UNAVAILABLE';
  end if;

  return query
    insert into public.tickets (
      service_date, number, customer_name, phone, note, service_id, service_name, duration_min,
      price_idr, preferred_barber_id, source, device_id, created_at, queued_at
    ) values (
      v_today, v_number, v_name, p_phone, nullif(btrim(p_note), ''), v_service.id, v_service.name,
      v_service.duration_min, v_service.price_idr, p_barber_id, p_source, p_device_id,
      -- now() adalah waktu mulai transaksi; clock_timestamp() mengikuti urutan nomor.
      clock_timestamp(), clock_timestamp()
    )
    returning *;
exception
  when unique_violation then
    raise exception 'ALREADY_QUEUED';
end
$$;

create function public.cancel_ticket(p_token uuid) returns setof public.tickets
language plpgsql security definer set search_path = ''
as $$
declare
  v_ticket public.tickets;
begin
  select * into v_ticket from public.tickets where token = p_token for update;
  if not found then
    raise exception 'NOT_FOUND';
  end if;
  if v_ticket.status not in ('waiting', 'called') then
    raise exception 'INVALID_TRANSITION';
  end if;
  return query update public.tickets set status = 'cancelled' where id = v_ticket.id returning *;
end
$$;

/** Pindah ke "siapa saja" tanpa kehilangan posisi. */
create function public.release_preference(p_token uuid) returns setof public.tickets
language plpgsql security definer set search_path = ''
as $$
declare
  v_ticket public.tickets;
begin
  select * into v_ticket from public.tickets where token = p_token for update;
  if not found then
    raise exception 'NOT_FOUND';
  end if;
  if v_ticket.status <> 'waiting' then
    raise exception 'INVALID_TRANSITION';
  end if;
  return query update public.tickets set preferred_barber_id = null where id = v_ticket.id returning *;
end
$$;

-- Fungsi untuk staf. Izin diperiksa di dalamnya.
create function public.call_next(p_barber_id uuid) returns setof public.tickets
language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid;
begin
  if not public.can_act_for(p_barber_id) then
    raise exception 'NOT_STAFF';
  end if;
  perform 1 from public.barbers
   where id = p_barber_id and is_active and status = 'available' for share;
  if not found then
    raise exception 'BARBER_UNAVAILABLE';
  end if;

  perform public.close_stale_tickets();

  -- skip locked: dua kapster yang menekan bersamaan mengambil baris berbeda.
  select id into v_id from public.tickets
   where service_date = public.shop_today() and status = 'waiting'
     and (preferred_barber_id is null or preferred_barber_id = p_barber_id)
   order by queued_at, number
   limit 1 for update skip locked;
  if not found then
    return;
  end if;

  return query
    update public.tickets
       set status = 'called', barber_id = p_barber_id, called_at = clock_timestamp()
     where id = v_id
    returning *;
exception
  -- Indeks one_active_per_barber: kapster ini masih memegang nomor lain.
  when unique_violation then
    raise exception 'BARBER_BUSY';
end
$$;

create function public.transition_ticket(p_ticket_id uuid, p_action text) returns setof public.tickets
language plpgsql security definer set search_path = ''
as $$
declare
  v_ticket public.tickets;
  v_status text;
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

  return query
    update public.tickets set
      status = v_status,
      barber_id = case when v_status = 'waiting' then null else barber_id end,
      preferred_barber_id = case when p_action = 'release' then null else preferred_barber_id end,
      called_at = case when v_status = 'waiting' then null else called_at end,
      queued_at = case when p_action = 'requeue' then clock_timestamp() else queued_at end,
      started_at = case when p_action = 'start' then clock_timestamp() else started_at end,
      finished_at = case when p_action = 'finish' then clock_timestamp() else finished_at end
    where id = v_ticket.id
    returning *;
exception
  -- Pelanggan yang dikembalikan sudah mengambil nomor baru dari perangkat yang sama.
  when unique_violation then
    raise exception 'ALREADY_QUEUED';
end
$$;

create function public.set_barber_status(p_barber_id uuid, p_status text) returns setof public.barbers
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.can_act_for(p_barber_id) then
    raise exception 'NOT_STAFF';
  end if;
  return query update public.barbers set status = p_status where id = p_barber_id returning *;
end
$$;

grant execute on function
  public.call_next(uuid),
  public.transition_ticket(uuid, text),
  public.set_barber_status(uuid, text)
  to app_staff;

-- Kapster yang sedang memegang pelanggan hari ini tidak boleh dinonaktifkan.
-- Baris kapster sudah terkunci saat trigger berjalan, dan call_next mengunci baris yang sama.
create function public.keep_serving_barber() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_number integer;
begin
  select number into v_number from public.tickets
   where barber_id = old.id and status in ('called', 'serving') and service_date = public.shop_today();
  if found then
    raise exception 'BARBER_HOLDING' using detail = v_number::text;
  end if;
  return new;
end
$$;

create trigger keep_serving before update on public.barbers
  for each row when (old.is_active and not new.is_active)
  execute function public.keep_serving_barber();
