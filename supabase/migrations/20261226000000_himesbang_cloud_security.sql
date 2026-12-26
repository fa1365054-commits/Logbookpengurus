do $$
declare
  logbook_id_type text;
  swap_id_type text;
begin
  select udt_name into logbook_id_type
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'logbook_piket'
      and column_name = 'id';
  select udt_name into swap_id_type
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'pengajuan_tukar_jadwal'
      and column_name = 'id';

  if logbook_id_type is distinct from 'uuid' then
    alter table public.logbook_piket alter column id drop default;
    alter table public.logbook_piket
      alter column id type uuid using id::uuid;
  end if;
  if swap_id_type is distinct from 'uuid' then
    alter table public.pengajuan_tukar_jadwal alter column id drop default;
    alter table public.pengajuan_tukar_jadwal
      alter column id type uuid using id::uuid;
  end if;
exception when others then
  raise exception 'Could not convert logbook_piket.id and pengajuan_tukar_jadwal.id to UUID. Back up the tables and resolve non-UUID IDs or dependent foreign keys before rerunning. Details: %', sqlerrm;
end
$$;

alter table public.pengurus_accounts
  add column if not exists supabase_user_id uuid unique,
  add column if not exists aktif boolean not null default true;

alter table public.logbook_piket
  add column if not exists client_id text,
  add column if not exists metadata jsonb not null default '{}'::jsonb;
alter table public.logbook_piket
  alter column id set default gen_random_uuid();

drop index if exists public.logbook_piket_client_id_key;
create unique index logbook_piket_client_id_key
  on public.logbook_piket (client_id);
create index if not exists logbook_piket_user_created_at_idx
  on public.logbook_piket (user_id, created_at desc);

alter table public.pengajuan_tukar_jadwal
  add column if not exists client_id text,
  add column if not exists pengaju_id text,
  add column if not exists pengganti_id text,
  add column if not exists ditinjau_pada timestamptz;
alter table public.pengajuan_tukar_jadwal
  alter column id set default gen_random_uuid();

revoke all on table public.logbook_piket from anon, authenticated;
grant select, insert, update, delete on public.logbook_piket to authenticated;

revoke all on table public.konfigurasi_piket from anon, authenticated;
grant select, insert, update, delete on public.konfigurasi_piket to authenticated;

revoke all on table public.pengajuan_tukar_jadwal from anon, authenticated;
grant select, insert, update, delete on public.pengajuan_tukar_jadwal to authenticated;

drop index if exists public.pengajuan_tukar_jadwal_client_id_key;
create unique index pengajuan_tukar_jadwal_client_id_key
  on public.pengajuan_tukar_jadwal (client_id);

create or replace function public.current_himesbang_account_id()
returns text
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select account.id
  from public.pengurus_accounts as account
  where account.supabase_user_id = auth.uid()
    and account.aktif
  limit 1
$$;

create or replace function public.current_himesbang_is_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce((
    select account.is_admin
      or lower(account.role) in ('admin', 'sekum', 'personalia')
    from public.pengurus_accounts as account
    where account.supabase_user_id = auth.uid()
      and account.aktif
    limit 1
  ), false)
$$;

revoke all on function public.current_himesbang_account_id() from public, anon;
revoke all on function public.current_himesbang_is_admin() from public, anon;
grant execute on function public.current_himesbang_account_id() to authenticated;
grant execute on function public.current_himesbang_is_admin() to authenticated;

alter table public.pengurus_accounts enable row level security;
alter table public.logbook_piket enable row level security;
alter table public.konfigurasi_piket enable row level security;
alter table public.pengajuan_tukar_jadwal enable row level security;

revoke all on table public.pengurus_accounts from anon, authenticated;
grant select (
  id, username, nim, nama, divisi, jabatan, role, is_admin, aktif, created_at
) on public.pengurus_accounts to authenticated;
grant insert (
  id, username, nim, nama, divisi, jabatan, role, is_admin, aktif, password, created_at
) on public.pengurus_accounts to authenticated;
grant update (
  username, nim, nama, divisi, jabatan, role, is_admin, aktif
) on public.pengurus_accounts to authenticated;

drop policy if exists pengurus_accounts_read_self_or_admin on public.pengurus_accounts;
create policy pengurus_accounts_read_profiles
  on public.pengurus_accounts for select to authenticated
  using (aktif or public.current_himesbang_is_admin());

drop policy if exists pengurus_accounts_admin_insert on public.pengurus_accounts;
create policy pengurus_accounts_admin_insert
  on public.pengurus_accounts for insert to authenticated
  with check (public.current_himesbang_is_admin());

drop policy if exists pengurus_accounts_admin_update on public.pengurus_accounts;
create policy pengurus_accounts_admin_update
  on public.pengurus_accounts for update to authenticated
  using (public.current_himesbang_is_admin())
  with check (public.current_himesbang_is_admin());

drop policy if exists logbook_piket_read_self_or_admin on public.logbook_piket;
create policy logbook_piket_read_self_or_admin
  on public.logbook_piket for select to authenticated
  using (user_id = public.current_himesbang_account_id() or public.current_himesbang_is_admin());

drop policy if exists logbook_piket_insert_self on public.logbook_piket;
create policy logbook_piket_insert_self
  on public.logbook_piket for insert to authenticated
  with check (
    user_id = public.current_himesbang_account_id()
    and status in ('Menunggu', 'Berjalan')
    and poin = 0
  );

drop policy if exists logbook_piket_update_self_or_admin on public.logbook_piket;
create policy logbook_piket_update_self_or_admin
  on public.logbook_piket for update to authenticated
  using (user_id = public.current_himesbang_account_id() or public.current_himesbang_is_admin())
  with check (user_id = public.current_himesbang_account_id() or public.current_himesbang_is_admin());

drop policy if exists logbook_piket_admin_delete on public.logbook_piket;
create policy logbook_piket_admin_delete
  on public.logbook_piket for delete to authenticated
  using (public.current_himesbang_is_admin());

create or replace function public.guard_logbook_piket_update()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  account_id text;
  min_minutes integer;
  points_per_shift integer;
begin
  if public.current_himesbang_is_admin() then
    return new;
  end if;

  account_id := public.current_himesbang_account_id();
  if account_id is null or old.user_id <> account_id or new.user_id <> old.user_id then
    raise exception 'Akun tidak berwenang mengubah laporan ini';
  end if;

  if old.kategori = 'LOGBOOK' or new.kategori <> old.kategori then
    raise exception 'Logbook kegiatan hanya dapat diverifikasi evaluator';
  end if;
  if old.status <> 'Berjalan' or new.status <> 'Disetujui'
    or old.waktu_pulang is not null or new.waktu_pulang is null then
    raise exception 'Perubahan absensi piket tidak valid';
  end if;
  if new.waktu_pulang < old.waktu_masuk then
    raise exception 'Waktu pulang tidak boleh sebelum waktu masuk';
  end if;

  select coalesce((nilai ->> 'minDurasiMenit')::integer, 120),
         coalesce((nilai ->> 'poinPerPiket')::integer, 5)
    into min_minutes, points_per_shift
    from public.konfigurasi_piket
    where kunci = 'sekre_config';

  if new.waktu_pulang < old.waktu_masuk + make_interval(mins => min_minutes) then
    raise exception 'Durasi piket minimum belum terpenuhi';
  end if;
  if new.poin <> points_per_shift then
    raise exception 'Poin piket tidak valid';
  end if;

  new.nama := old.nama;
  new.divisi := old.divisi;
  new.jabatan := old.jabatan;
  new.jenis_piket := old.jenis_piket;
  new.nama_digantikan := old.nama_digantikan;
  new.judul_kegiatan := old.judul_kegiatan;
  new.deskripsi := old.deskripsi;
  new.tanggal_iso := old.tanggal_iso;
  new.waktu_masuk := old.waktu_masuk;
  new.koordinat_masuk := old.koordinat_masuk;
  new.foto_masuk_url := old.foto_masuk_url;
  new.diverifikasi_oleh := old.diverifikasi_oleh;
  new.client_id := old.client_id;
  new.metadata := old.metadata;
  return new;
end
$$;

drop trigger if exists logbook_piket_guard_update on public.logbook_piket;
create trigger logbook_piket_guard_update
  before update on public.logbook_piket
  for each row execute function public.guard_logbook_piket_update();

drop policy if exists konfigurasi_piket_read_authenticated on public.konfigurasi_piket;
create policy konfigurasi_piket_read_authenticated
  on public.konfigurasi_piket for select to authenticated
  using (kunci in ('jadwal_piket', 'sekre_config'));

drop policy if exists konfigurasi_piket_admin_write on public.konfigurasi_piket;
create policy konfigurasi_piket_admin_write
  on public.konfigurasi_piket for all to authenticated
  using (public.current_himesbang_is_admin())
  with check (public.current_himesbang_is_admin());

drop policy if exists pengajuan_tukar_read_participants_or_admin on public.pengajuan_tukar_jadwal;
create policy pengajuan_tukar_read_participants_or_admin
  on public.pengajuan_tukar_jadwal for select to authenticated
  using (
    pengaju_id = public.current_himesbang_account_id()
    or pengganti_id = public.current_himesbang_account_id()
    or public.current_himesbang_is_admin()
  );

drop policy if exists pengajuan_tukar_insert_self on public.pengajuan_tukar_jadwal;
create policy pengajuan_tukar_insert_self
  on public.pengajuan_tukar_jadwal for insert to authenticated
  with check (
    pengaju_id = public.current_himesbang_account_id()
    and status = 'MENUNGGU_BPH'
  );

drop policy if exists pengajuan_tukar_admin_update on public.pengajuan_tukar_jadwal;
create policy pengajuan_tukar_admin_update
  on public.pengajuan_tukar_jadwal for update to authenticated
  using (public.current_himesbang_is_admin())
  with check (public.current_himesbang_is_admin());

drop policy if exists pengajuan_tukar_admin_delete on public.pengajuan_tukar_jadwal;
create policy pengajuan_tukar_admin_delete
  on public.pengajuan_tukar_jadwal for delete to authenticated
  using (public.current_himesbang_is_admin());

drop policy if exists bukti_piket_authenticated_upload on storage.objects;
create policy bukti_piket_authenticated_upload
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'bukti-piket'
    and owner_id = auth.uid()::text
  );

drop policy if exists bukti_piket_owner_delete on storage.objects;
create policy bukti_piket_owner_delete
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'bukti-piket'
    and owner_id = auth.uid()::text
  );

do $$
begin
  alter publication supabase_realtime add table public.pengurus_accounts;
exception when duplicate_object then null;
end
$$;

do $$
begin
  alter publication supabase_realtime add table public.logbook_piket;
exception when duplicate_object then null;
end
$$;

do $$
begin
  alter publication supabase_realtime add table public.konfigurasi_piket;
exception when duplicate_object then null;
end
$$;

do $$
begin
  alter publication supabase_realtime add table public.pengajuan_tukar_jadwal;
exception when duplicate_object then null;
end
$$;
