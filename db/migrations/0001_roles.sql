-- Hak akses diberikan satu per satu. Izin EXECUTE bawaan untuk PUBLIC bersifat global,
-- jadi "in schema" saja tidak mencabutnya.
alter default privileges revoke execute on functions from public;

-- Aksi staf berjalan dengan role ini, sehingga RLS berlaku. Tidak bisa login sendiri.
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'app_staff') then
    create role app_staff nologin;
  end if;
  execute format('grant app_staff to %I with inherit false, set true', current_user);
end
$$;

grant usage on schema public to app_staff;
