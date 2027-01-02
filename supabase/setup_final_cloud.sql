-- Run once in the Supabase SQL Editor after taking a database backup.
-- The first run deliberately truncates the four application tables. A setup
-- marker prevents later runs from deleting live data or resetting passwords.
begin;

create extension if not exists pgcrypto;

create table if not exists public.pengurus_accounts (
  id text primary key default gen_random_uuid()::text,
  username text not null,
  nim text,
  nama text not null default '',
  divisi text not null default '',
  jabatan text not null default '',
  role text not null default 'pengurus',
  is_admin boolean not null default false,
  aktif boolean not null default true,
  password text,
  supabase_user_id uuid unique,
  avatar_url text,
  created_at timestamptz not null default now()
);

alter table public.pengurus_accounts
  add column if not exists username text,
  add column if not exists nim text,
  add column if not exists nama text not null default '',
  add column if not exists divisi text not null default '',
  add column if not exists jabatan text not null default '',
  add column if not exists role text not null default 'pengurus',
  add column if not exists is_admin boolean not null default false,
  add column if not exists aktif boolean not null default true,
  add column if not exists password text,
  add column if not exists supabase_user_id uuid,
  add column if not exists avatar_url text,
  add column if not exists created_at timestamptz not null default now();

create table if not exists public.logbook_piket (
  id uuid primary key default gen_random_uuid(),
  client_id text,
  user_id text not null,
  nama text not null default '',
  divisi text not null default '',
  jabatan text not null default '',
  kategori text not null default 'LOGBOOK',
  jenis_piket text not null default '',
  nama_digantikan text not null default '',
  judul_kegiatan text not null default '',
  deskripsi text not null default '',
  poin integer not null default 0,
  status text not null default 'Menunggu',
  tanggal_iso date,
  waktu_masuk timestamptz,
  waktu_pulang timestamptz,
  koordinat_masuk jsonb,
  koordinat_pulang jsonb,
  foto_masuk_url text not null default '',
  foto_pulang_url text not null default '',
  diverifikasi_oleh text not null default '',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.logbook_piket
  add column if not exists client_id text,
  add column if not exists user_id text,
  add column if not exists nama text not null default '',
  add column if not exists divisi text not null default '',
  add column if not exists jabatan text not null default '',
  add column if not exists kategori text not null default 'LOGBOOK',
  add column if not exists jenis_piket text not null default '',
  add column if not exists nama_digantikan text not null default '',
  add column if not exists judul_kegiatan text not null default '',
  add column if not exists deskripsi text not null default '',
  add column if not exists poin integer not null default 0,
  add column if not exists status text not null default 'Menunggu',
  add column if not exists tanggal_iso date,
  add column if not exists waktu_masuk timestamptz,
  add column if not exists waktu_pulang timestamptz,
  add column if not exists koordinat_masuk jsonb,
  add column if not exists koordinat_pulang jsonb,
  add column if not exists foto_masuk_url text not null default '',
  add column if not exists foto_pulang_url text not null default '',
  add column if not exists diverifikasi_oleh text not null default '',
  add column if not exists metadata jsonb not null default '{}'::jsonb,
  add column if not exists created_at timestamptz not null default now();

create table if not exists public.pengajuan_tukar_jadwal (
  id uuid primary key default gen_random_uuid(),
  client_id text,
  pengaju_id text not null,
  nama_pengaju text not null default '',
  divisi_pengaju text not null default '',
  hari_asal text not null default '',
  pengganti_id text not null,
  nama_pengganti text not null default '',
  hari_tujuan text not null default '',
  alasan text not null default '',
  info_ksm jsonb not null default '{}'::jsonb,
  status text not null default 'MENUNGGU_BPH',
  diproses_oleh text not null default '',
  ditinjau_pada timestamptz,
  created_at timestamptz not null default now()
);

alter table public.pengajuan_tukar_jadwal
  add column if not exists client_id text,
  add column if not exists pengaju_id text,
  add column if not exists nama_pengaju text not null default '',
  add column if not exists divisi_pengaju text not null default '',
  add column if not exists hari_asal text not null default '',
  add column if not exists pengganti_id text,
  add column if not exists nama_pengganti text not null default '',
  add column if not exists hari_tujuan text not null default '',
  add column if not exists alasan text not null default '',
  add column if not exists info_ksm jsonb not null default '{}'::jsonb,
  add column if not exists status text not null default 'MENUNGGU_BPH',
  add column if not exists diproses_oleh text not null default '',
  add column if not exists ditinjau_pada timestamptz,
  add column if not exists created_at timestamptz not null default now();

create table if not exists public.konfigurasi_piket (
  kunci text primary key,
  nilai jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  id text,
  custom_divisions jsonb not null default '[]'::jsonb,
  custom_positions jsonb not null default '[]'::jsonb,
  jadwal_piket jsonb not null default '{}'::jsonb,
  sekre_config jsonb not null default '{}'::jsonb
);

alter table public.konfigurasi_piket
  add column if not exists kunci text,
  add column if not exists nilai jsonb not null default '{}'::jsonb,
  add column if not exists updated_at timestamptz not null default now(),
  add column if not exists id text,
  add column if not exists custom_divisions jsonb not null default '[]'::jsonb,
  add column if not exists custom_positions jsonb not null default '[]'::jsonb,
  add column if not exists jadwal_piket jsonb not null default '{}'::jsonb,
  add column if not exists sekre_config jsonb not null default '{}'::jsonb;

create table if not exists public.himesbang_cloud_setup_state (
  setup_key text primary key,
  applied_at timestamptz not null default now()
);
revoke all on public.himesbang_cloud_setup_state from public, anon, authenticated;

-- This one-time cleanup is intentional: it removes all rows, not just demo rows.
do $$
declare
  logbook_id_type text;
  swap_id_type text;
begin
  if not exists (
    select 1 from public.himesbang_cloud_setup_state
    where setup_key = 'setup_final_cloud_v1'
  ) then
    execute 'truncate table public.logbook_piket, public.pengajuan_tukar_jadwal, public.konfigurasi_piket, public.pengurus_accounts restart identity cascade';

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
        alter column id type uuid using id::text::uuid;
    end if;
    if swap_id_type is distinct from 'uuid' then
      alter table public.pengajuan_tukar_jadwal alter column id drop default;
      alter table public.pengajuan_tukar_jadwal
        alter column id type uuid using id::text::uuid;
    end if;
  end if;
exception when others then
  raise exception 'Setup berhenti saat membersihkan data atau mengubah ID logbook/tukar jadwal ke UUID. Periksa foreign key yang bergantung pada kolom ID. Detail: %', sqlerrm;
end
$$;

alter table public.logbook_piket alter column id set default gen_random_uuid();
alter table public.pengajuan_tukar_jadwal alter column id set default gen_random_uuid();
alter table public.konfigurasi_piket alter column id set default 'default';
alter table public.konfigurasi_piket alter column id set not null;

create unique index if not exists pengurus_accounts_username_key
  on public.pengurus_accounts (username);
create unique index if not exists pengurus_accounts_username_lower_key
  on public.pengurus_accounts (lower(username));
create unique index if not exists pengurus_accounts_nim_lower_key
  on public.pengurus_accounts (lower(nim))
  where nim is not null;
create unique index if not exists pengurus_accounts_supabase_user_id_key
  on public.pengurus_accounts (supabase_user_id)
  where supabase_user_id is not null;
create unique index if not exists konfigurasi_piket_kunci_key
  on public.konfigurasi_piket (kunci);
create unique index if not exists konfigurasi_piket_id_unique
  on public.konfigurasi_piket (id);
create unique index if not exists logbook_piket_client_id_key
  on public.logbook_piket (client_id);
create index if not exists logbook_piket_user_created_at_idx
  on public.logbook_piket (user_id, created_at desc);
create unique index if not exists pengajuan_tukar_jadwal_client_id_key
  on public.pengajuan_tukar_jadwal (client_id);

create or replace function public.current_himesbang_account_id()
returns text
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select account.id::text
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
    select lower(account.username) in ('sekum', 'personalia')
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
alter table public.pengajuan_tukar_jadwal enable row level security;
alter table public.konfigurasi_piket enable row level security;

revoke all on public.pengurus_accounts from anon, authenticated;
grant select (id, username, nim, nama, divisi, jabatan, role, is_admin, aktif, avatar_url, created_at)
  on public.pengurus_accounts to authenticated;
drop policy if exists pengurus_accounts_read_profiles on public.pengurus_accounts;
drop policy if exists pengurus_accounts_read_self_or_admin on public.pengurus_accounts;
drop policy if exists pengurus_accounts_admin_insert on public.pengurus_accounts;
drop policy if exists pengurus_accounts_admin_update on public.pengurus_accounts;
create policy pengurus_accounts_read_profiles
  on public.pengurus_accounts for select to authenticated
  using (aktif or public.current_himesbang_is_admin());

revoke all on public.logbook_piket from anon, authenticated;
grant select, insert, update, delete on public.logbook_piket to authenticated;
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
    or old.waktu_pulang is not null or new.waktu_pulang is null
    or old.waktu_masuk is null then
    raise exception 'Perubahan absensi piket tidak valid';
  end if;
  if new.waktu_pulang < old.waktu_masuk then
    raise exception 'Waktu pulang tidak boleh sebelum waktu masuk';
  end if;

  select coalesce((nilai ->> 'minDurasiMenit')::integer, 120),
         coalesce((nilai ->> 'poinPerPiket')::integer, 5)
    into min_minutes, points_per_shift
    from public.konfigurasi_piket
    where id = 'default';
  min_minutes := coalesce(min_minutes, 120);
  points_per_shift := coalesce(points_per_shift, 5);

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

revoke all on public.konfigurasi_piket from anon, authenticated;
grant select, insert, update, delete on public.konfigurasi_piket to authenticated;
drop policy if exists konfigurasi_piket_read_authenticated on public.konfigurasi_piket;
create policy konfigurasi_piket_read_authenticated
  on public.konfigurasi_piket for select to authenticated
  using (id = 'default');
drop policy if exists konfigurasi_piket_admin_write on public.konfigurasi_piket;
create policy konfigurasi_piket_admin_write
  on public.konfigurasi_piket for all to authenticated
  using (public.current_himesbang_is_admin())
  with check (public.current_himesbang_is_admin());

revoke all on public.pengajuan_tukar_jadwal from anon, authenticated;
grant select, insert, update, delete on public.pengajuan_tukar_jadwal to authenticated;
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

insert into storage.buckets (id, name, public)
values ('bukti-piket', 'bukti-piket', true)
on conflict (id) do update set public = true;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 81920, array['image/jpeg'])
on conflict (id) do update
  set public = true,
      file_size_limit = 81920,
      allowed_mime_types = array['image/jpeg'];
drop policy if exists avatars_owner_read on storage.objects;
create policy avatars_owner_read
  on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and owner_id = auth.uid()::text);
drop policy if exists bukti_piket_authenticated_upload on storage.objects;
create policy bukti_piket_authenticated_upload
  on storage.objects for insert to authenticated
  with check (bucket_id = 'bukti-piket' and owner_id = auth.uid()::text);
drop policy if exists bukti_piket_owner_delete on storage.objects;
create policy bukti_piket_owner_delete
  on storage.objects for delete to authenticated
  using (bucket_id = 'bukti-piket' and owner_id = auth.uid()::text);
drop policy if exists avatars_owner_upload on storage.objects;
create policy avatars_owner_upload
  on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and owner_id = auth.uid()::text);
drop policy if exists avatars_owner_update on storage.objects;
create policy avatars_owner_update
  on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and owner_id = auth.uid()::text)
  with check (bucket_id = 'avatars' and owner_id = auth.uid()::text);
drop policy if exists avatars_owner_delete on storage.objects;
create policy avatars_owner_delete
  on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and owner_id = auth.uid()::text);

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

do $$
begin
  if not exists (
    select 1 from public.himesbang_cloud_setup_state
    where setup_key = 'setup_final_cloud_v1'
  ) then
    insert into public.pengurus_accounts
      (id, username, nim, nama, divisi, jabatan, role, is_admin, aktif, password)
    values
      ('10000000-0000-4000-8000-000000000001', 'sekum', 'sekum',
       'Sekretaris Umum HIMESBANG', 'BPH', 'Sekretaris Umum', 'sekum', true, true, 'sekum2027'),
      ('10000000-0000-4000-8000-000000000002', 'personalia', 'personalia',
       'Divisi Personalia HIMESBANG', 'Personalia', 'Koordinator Personalia',
       'personalia', true, true, 'personalia2027')
    on conflict (username) do update set
      nim = excluded.nim,
      nama = excluded.nama,
      divisi = excluded.divisi,
      jabatan = excluded.jabatan,
      role = excluded.role,
      is_admin = true,
      aktif = true;

    insert into public.himesbang_cloud_setup_state (setup_key)
    values ('setup_final_cloud_v1')
    on conflict (setup_key) do nothing;
  end if;
end
$$;

commit;
