begin;

alter table public.konfigurasi_piket
  add column if not exists id text,
  add column if not exists custom_divisions jsonb not null default '[]'::jsonb,
  add column if not exists custom_positions jsonb not null default '[]'::jsonb,
  add column if not exists jadwal_piket jsonb not null default '{}'::jsonb,
  add column if not exists sekre_config jsonb not null default '{}'::jsonb;

do $$
declare
  target_key text;
begin
  select kunci into target_key
    from public.konfigurasi_piket
    where id = 'default'
    order by kunci
    limit 1;
  if target_key is null then
    select kunci into target_key
      from public.konfigurasi_piket
      where kunci = 'default'
      limit 1;
  end if;
  if target_key is null then
    select kunci into target_key
      from public.konfigurasi_piket
      order by kunci
      limit 1;
  end if;

  if target_key is null then
    insert into public.konfigurasi_piket
      (kunci, id, nilai, custom_divisions, custom_positions, jadwal_piket, sekre_config)
    values ('sekre_config', 'default', '{}'::jsonb, '[]'::jsonb, '[]'::jsonb, '{}'::jsonb, '{}'::jsonb);
  else
    update public.konfigurasi_piket as target
      set id = 'default',
          custom_divisions = coalesce(
            nullif(target.custom_divisions, '[]'::jsonb),
            (select nilai from public.konfigurasi_piket where kunci = 'custom_divisions'),
            '[]'::jsonb
          ),
          custom_positions = coalesce(
            nullif(target.custom_positions, '[]'::jsonb),
            (select nilai from public.konfigurasi_piket where kunci = 'custom_positions'),
            '[]'::jsonb
          ),
          jadwal_piket = coalesce(
            nullif(target.jadwal_piket, '{}'::jsonb),
            (select nilai from public.konfigurasi_piket where kunci = 'jadwal_piket'),
            '{}'::jsonb
          ),
          sekre_config = coalesce(
            nullif(target.sekre_config, '{}'::jsonb),
            (select nilai from public.konfigurasi_piket where kunci = 'sekre_config'),
            target.nilai,
            '{}'::jsonb
          ),
          nilai = coalesce(
            (select nilai from public.konfigurasi_piket where kunci = 'sekre_config'),
            target.nilai,
            '{}'::jsonb
          )
      where target.kunci = target_key;

    delete from public.konfigurasi_piket
      where kunci <> target_key;
    update public.konfigurasi_piket
      set kunci = 'sekre_config', updated_at = now()
      where kunci = target_key;
  end if;
end
$$;

alter table public.konfigurasi_piket
  alter column id set default 'default',
  alter column id set not null;

create unique index if not exists konfigurasi_piket_id_unique
  on public.konfigurasi_piket (id);

drop policy if exists konfigurasi_piket_read_authenticated on public.konfigurasi_piket;
create policy konfigurasi_piket_read_authenticated
  on public.konfigurasi_piket for select to authenticated
  using (id = 'default');

commit;
