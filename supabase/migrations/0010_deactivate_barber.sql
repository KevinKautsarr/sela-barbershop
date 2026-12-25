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

create or replace function public.call_next(p_barber_id uuid) returns setof public.tickets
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
