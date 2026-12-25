create or replace function public.take_ticket(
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
