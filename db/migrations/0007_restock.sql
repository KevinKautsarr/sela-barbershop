-- Selisih, bukan angka akhir: stok yang terjual saat formulir terbuka tidak tertimpa.
create function public.adjust_stock(p_product_id uuid, p_delta integer) returns setof public.products
language plpgsql security definer set search_path = ''
as $$
declare
  v_stock integer;
begin
  if public.staff_role() is distinct from 'owner' then
    raise exception 'NOT_STAFF';
  end if;
  select stock into v_stock from public.products where id = p_product_id for update;
  if not found then
    raise exception 'NOT_FOUND';
  end if;
  if v_stock + p_delta < 0 then
    raise exception 'OUT_OF_STOCK';
  end if;
  return query update public.products set stock = stock + p_delta where id = p_product_id returning *;
end
$$;

grant execute on function public.adjust_stock(uuid, integer) to app_staff;
