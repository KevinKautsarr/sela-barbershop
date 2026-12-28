create table public.reviews (
  -- Satu nomor, satu ulasan.
  ticket_id uuid primary key references public.tickets (id),
  barber_id uuid not null references public.barbers (id),
  rating integer not null check (rating between 1 and 5),
  comment text check (char_length(comment) between 1 and 280),
  is_hidden boolean not null default false,
  created_at timestamptz not null default now()
);
create index reviews_by_barber on public.reviews (barber_id);
create index reviews_recent on public.reviews (created_at desc);

alter table public.reviews enable row level security;
grant select, update (is_hidden) on public.reviews to app_staff;
create policy owner_read on public.reviews for select to app_staff
  using ((select public.staff_role()) = 'owner');
create policy owner_update on public.reviews for update to app_staff
  using ((select public.staff_role()) = 'owner') with check ((select public.staff_role()) = 'owner');

-- Dipanggil server dengan token pelanggan, jadi app_staff tidak diberi izin.
create function public.submit_review(p_token uuid, p_rating integer, p_comment text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_ticket public.tickets;
  v_comment text := nullif(btrim(p_comment), '');
begin
  if p_rating is null or p_rating not between 1 and 5 or char_length(v_comment) > 280 then
    raise exception 'INVALID_REVIEW';
  end if;
  select * into v_ticket from public.tickets where token = p_token for update;
  if not found then
    raise exception 'NOT_FOUND';
  end if;
  if exists (select 1 from public.reviews where ticket_id = v_ticket.id) then
    raise exception 'ALREADY_REVIEWED';
  end if;
  if v_ticket.status <> 'done' then
    raise exception 'INVALID_TRANSITION';
  end if;
  insert into public.reviews (ticket_id, barber_id, rating, comment) values (v_ticket.id, v_ticket.barber_id, p_rating, v_comment);
end
$$;
