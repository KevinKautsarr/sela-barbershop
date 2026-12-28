create function public.shop_date(p_at timestamptz) returns date
language sql stable security definer set search_path = ''
as $$
  select (p_at at time zone s.timezone)::date from public.shop_settings s where s.id = 1
$$;

create or replace function public.shop_today() returns date
language sql stable security definer set search_path = ''
as $$
  select public.shop_date(now())
$$;

-- Tanggal transaksi adalah tanggal toko saat dibayar; yang dibatalkan tidak ikut.
create function public.sales_report(p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if public.staff_role() is distinct from 'owner' then
    raise exception 'NOT_STAFF';
  end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 366 then
    raise exception 'INVALID_RANGE';
  end if;

  return (
    with s as (
      select * from public.sales where service_date between p_from and p_to and voided_at is null
    ), i as (
      select i.* from public.sale_items i join s on s.id = i.sale_id
    ), t as (
      select * from public.tickets where service_date between p_from and p_to
    )
    select jsonb_build_object(
      'revenueIdr', (select coalesce(sum(total_idr), 0) from s),
      'serviceIdr', (select coalesce(sum(qty * unit_price_idr::bigint), 0) from i where kind = 'service'),
      'productIdr', (select coalesce(sum(qty * unit_price_idr::bigint), 0) from i where kind = 'product'),
      'cashIdr', (select coalesce(sum(total_idr), 0) from s where method = 'cash'),
      'qrisIdr', (select coalesce(sum(total_idr), 0) from s where method = 'qris'),
      'saleCount', (select count(*) from s),
      'daily', (
        select jsonb_agg(jsonb_build_object('date', d.day::date, 'revenueIdr',
            (select coalesce(sum(total_idr), 0) from s where s.service_date = d.day::date)) order by d.day)
          from generate_series(p_from::timestamp, p_to::timestamp, interval '1 day') as d(day)),
      'topServices', (
        select coalesce(jsonb_agg(jsonb_build_object('name', x.name, 'count', x.n, 'revenueIdr', x.revenue)
            order by x.n desc, x.revenue desc, x.name), '[]')
          from (select name, count(*) as n, sum(unit_price_idr) as revenue from i where kind = 'service' group by name) x),
      'barbers', (
        select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'name', b.name, 'heads', x.n,
            'revenueIdr', x.revenue, 'commissionIdr', x.commission) order by x.commission desc, b.name), '[]')
          from (select barber_id, count(*) as n, sum(unit_price_idr) as revenue, sum(commission_idr) as commission
                  from i where kind = 'service' group by barber_id) x
          join public.barbers b on b.id = x.barber_id),
      -- queued_at, supaya orang yang masuk lagi setelah terlewat tidak membengkakkan rata-rata.
      'avgWaitMin', (select round(avg(extract(epoch from called_at - queued_at)) / 60)::integer from t where status = 'done'),
      'skippedCount', (select count(*) from t where status = 'skipped')
    )
  );
end
$$;

grant execute on function public.sales_report(date, date) to app_staff;
