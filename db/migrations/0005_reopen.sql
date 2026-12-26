-- Menambah 'reopen': "Selesai" yang tertekan tidak sengaja bisa diurungkan sebentar.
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
