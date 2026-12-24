create function public.call_next(p_barber_id uuid) returns setof public.tickets
language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid;
begin
  if not public.can_act_for(p_barber_id) then
    raise exception 'NOT_STAFF';
  end if;
  if not exists (
    select 1 from public.barbers where id = p_barber_id and is_active and status = 'available'
  ) then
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
  end;
  if v_status is null then
    raise exception 'INVALID_TRANSITION';
  end if;

  -- Nomor terlewat boleh dikembalikan staf mana pun; sisanya milik kapster yang memanggil.
  if p_action <> 'requeue' and not public.can_act_for(v_ticket.barber_id) then
    raise exception 'NOT_STAFF';
  end if;

  return query
    update public.tickets set
      status = v_status,
      barber_id = case when v_status = 'waiting' then null else barber_id end,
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
  to authenticated;
