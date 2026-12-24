-- Menonaktifkan kapster berarti mencabut aksesnya juga.
create or replace function public.staff_role() returns text
language sql stable security definer set search_path = ''
as $$
  select s.role from public.staff s
    left join public.barbers b on b.id = s.barber_id
   where s.user_id = (select auth.uid()) and (s.barber_id is null or b.is_active)
$$;

create or replace function public.can_act_for(p_barber_id uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce(public.staff_role() in ('owner', 'cashier'), false) or exists (
    select 1 from public.staff s
    where s.user_id = (select auth.uid()) and s.barber_id = p_barber_id and public.staff_role() is not null
  )
$$;

alter policy own_or_owner_read on public.staff
  using ((select public.staff_role()) is not null
    and (user_id = (select auth.uid()) or (select public.staff_role()) = 'owner'));
