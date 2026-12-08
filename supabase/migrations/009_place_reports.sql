-- 009: hlásenie chýb pri miestach (zlá poloha, zatvorené, názov, duplicita, iné) + schvaľovanie správcom
create table if not exists public.place_reports (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  place_id int not null references public.places on delete cascade,
  kind text not null check (kind in ('poloha', 'zatvorene', 'nazov', 'duplicita', 'ine')),
  note text check (char_length(note) <= 1000),
  lat double precision check (lat between 47.7 and 49.7),
  lon double precision check (lon between 16.8 and 22.6),
  status text not null default 'pending' check (status in ('pending', 'resolved', 'dismissed')),
  created_at timestamptz not null default now()
);
create index if not exists place_reports_status on public.place_reports (status, created_at desc);
alter table public.place_reports enable row level security;
create policy "hlasenia pridanie" on public.place_reports for insert to authenticated
  with check (user_id = (select auth.uid()) and status = 'pending');
create policy "hlasenia citanie" on public.place_reports for select to authenticated
  using (user_id = (select auth.uid())
         or exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.is_admin));

-- správca: p_apply = true → hlásenie vybavené (pri navrhnutej polohe sa miesto presunie), false → zamietnuté
create or replace function public.resolve_report(p_id bigint, p_apply boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r public.place_reports; reg smallint;
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and is_admin) then
    raise exception 'Len pre správcu';
  end if;
  select * into r from public.place_reports where id = p_id and status = 'pending' for update;
  if not found then raise exception 'Hlásenie neexistuje alebo už bolo vybavené'; end if;
  if p_apply and r.lat is not null and r.lon is not null then
    select rg.id into reg from public.regions rg
      where extensions.st_contains(rg.geom, extensions.st_setsrid(extensions.st_makepoint(r.lon, r.lat), 4326)) limit 1;
    if reg is null then raise exception 'Bod nie je na Slovensku'; end if;
    update public.places set lat = r.lat, lon = r.lon, region_id = reg, updated_at = now() where id = r.place_id;
  end if;
  update public.place_reports set status = case when p_apply then 'resolved' else 'dismissed' end where id = p_id;
  return jsonb_build_object('status', case when p_apply then 'resolved' else 'dismissed' end, 'moved', p_apply and r.lat is not null);
end $$;
revoke execute on function public.resolve_report(bigint, boolean) from public, anon;
grant execute on function public.resolve_report(bigint, boolean) to authenticated;
