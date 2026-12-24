-- Memberi tahu semua layar bahwa ada perubahan. Kanalnya publik, jadi tanpa data:
-- setiap layar mengambil snapshot sendiri lewat API.
create function public.signal_queue_changed() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform realtime.send('{}'::jsonb, 'changed', 'queue', false);
  return null;
end
$$;

create trigger signal_change after insert or update or delete on public.tickets
  for each statement execute function public.signal_queue_changed();
create trigger signal_change after insert or update or delete on public.barbers
  for each statement execute function public.signal_queue_changed();
create trigger signal_change after insert or update or delete on public.services
  for each statement execute function public.signal_queue_changed();
create trigger signal_change after insert or update or delete on public.shop_settings
  for each statement execute function public.signal_queue_changed();
