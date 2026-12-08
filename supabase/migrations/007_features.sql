-- 007: overené návštevy (GPS), zoznam „chcem navštíviť", denník (poznámky + fotky),
--      návrhy miest so schvaľovaním, feed priateľov, rebríček podľa kategórie/kraja,
--      prevádzkové údaje z OSM.


create extension if not exists unaccent with schema extensions;

-- jednorazovo: správca aplikácie
-- update public.profiles set is_admin = true where username = 'simon.lesiga7';
-- Overená návšteva (check-in cez GPS do 500 m)
alter table public.visits add column if not exists verified boolean not null default false;

-- Prevádzkové údaje z OSM
alter table public.places
  add column if not exists opening_hours text,
  add column if not exists fee text,
  add column if not exists website text,
  add column if not exists phone text;

-- Správca (schvaľuje návrhy)
alter table public.profiles add column if not exists is_admin boolean not null default false;
-- používateľ si nesmie sám nastaviť is_admin
revoke update on public.profiles from authenticated, anon;
grant update (username, display_name, is_public) on public.profiles to authenticated;

-- Chcem navštíviť
create table if not exists public.wishlist (
  user_id uuid not null references auth.users on delete cascade,
  place_id int not null references public.places on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, place_id)
);
alter table public.wishlist enable row level security;
create policy "wishlist vlastny" on public.wishlist for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Súkromný denník: poznámka k návšteve
create table if not exists public.journal (
  user_id uuid not null references auth.users on delete cascade,
  place_id int not null references public.places on delete cascade,
  note text check (char_length(note) <= 4000),
  updated_at timestamptz not null default now(),
  primary key (user_id, place_id)
);
alter table public.journal enable row level security;
create policy "dennik vlastny" on public.journal for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Vlastné fotky (súbory v Storage bucket visit-photos, cesta <user_id>/<place_id>/<uuid>.jpg)
create table if not exists public.visit_photos (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users on delete cascade,
  place_id int not null references public.places on delete cascade,
  path text not null unique,
  created_at timestamptz not null default now()
);
create index if not exists visit_photos_user_place on public.visit_photos (user_id, place_id);
alter table public.visit_photos enable row level security;
create policy "fotky vlastne" on public.visit_photos for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and path like (select auth.uid())::text || '/%');

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('visit-photos', 'visit-photos', false, 5242880, array['image/jpeg', 'image/webp', 'image/png'])
on conflict (id) do nothing;

create policy "fotky citanie" on storage.objects for select to authenticated
  using (bucket_id = 'visit-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "fotky nahratie" on storage.objects for insert to authenticated
  with check (bucket_id = 'visit-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "fotky mazanie" on storage.objects for delete to authenticated
  using (bucket_id = 'visit-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Návrhy nových miest
create table if not exists public.suggestions (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null check (char_length(name) between 2 and 120),
  category_id text not null references public.categories,
  lat double precision not null check (lat between 47.7 and 49.7),
  lon double precision not null check (lon between 16.8 and 22.6),
  note text check (char_length(note) <= 1000),
  wikipedia_url text check (wikipedia_url is null or wikipedia_url ~ '^https://[a-z]+\.wikipedia\.org/'),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  place_id int references public.places on delete set null,
  created_at timestamptz not null default now()
);
alter table public.suggestions enable row level security;
create policy "navrhy pridanie" on public.suggestions for insert to authenticated
  with check (user_id = (select auth.uid()) and status = 'pending' and place_id is null);
create policy "navrhy citanie" on public.suggestions for select to authenticated
  using (user_id = (select auth.uid())
         or exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.is_admin));

create or replace function public.review_suggestion(p_id bigint, p_approve boolean, p_tier text default 'bonus')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare s public.suggestions; r smallint; new_id int; base text; cand text; n int := 0;
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and is_admin) then
    raise exception 'Len pre správcu';
  end if;
  select * into s from public.suggestions where id = p_id and status = 'pending' for update;
  if not found then raise exception 'Návrh neexistuje alebo už bol vybavený'; end if;
  if not p_approve then
    update public.suggestions set status = 'rejected' where id = p_id;
    return jsonb_build_object('status', 'rejected');
  end if;
  select rg.id into r from public.regions rg
    where extensions.st_contains(rg.geom, extensions.st_setsrid(extensions.st_makepoint(s.lon, s.lat), 4326)) limit 1;
  if r is null then raise exception 'Bod nie je na Slovensku'; end if;
  base := trim(both '-' from regexp_replace(lower(extensions.unaccent(s.name)), '[^a-z0-9]+', '-', 'g'));
  cand := base;
  while exists (select 1 from public.places where slug = cand) loop n := n + 1; cand := base || '-' || n; end loop;
  insert into public.places (slug, name, category_id, tier, region_id, lat, lon, wikipedia_url, sitelinks, unesco)
    values (cand, s.name, s.category_id, case when p_tier = 'main' then 'main' else 'bonus' end, r, s.lat, s.lon, s.wikipedia_url, 0, false)
    returning id into new_id;
  update public.suggestions set status = 'approved', place_id = new_id where id = p_id;
  return jsonb_build_object('status', 'approved', 'place_id', new_id, 'slug', cand);
end $$;
revoke execute on function public.review_suggestion(bigint, boolean, text) from public, anon;
grant execute on function public.review_suggestion(bigint, boolean, text) to authenticated;

-- Feed priateľov: posledné návštevy ľudí, ktorých sledujem (RLS pustí len verejné profily)
create or replace function public.friends_feed(p_limit int default 50)
returns table (username text, display_name text, place_id int, visited_on date, created_at timestamptz, verified boolean)
language sql stable security invoker set search_path = '' as $$
  select pr.username, pr.display_name, v.place_id, v.visited_on, v.created_at, v.verified
  from public.visits v
  join public.profiles pr on pr.id = v.user_id
  where v.user_id in (select f.followee_id from public.follows f where f.follower_id = auth.uid())
  order by v.created_at desc
  limit least(greatest(p_limit, 1), 200);
$$;

-- Rebríček s filtrom kategórie / kraja
drop function if exists public.leaderboard(text, int);
create or replace function public.leaderboard(p_scope text default 'all', p_limit int default 100,
                                              p_category text default null, p_region smallint default null)
returns table (user_id uuid, username text, display_name text, main_count bigint, total_count bigint, verified_count bigint, is_me boolean)
language sql stable security invoker set search_path = '' as $$
  select pr.id, pr.username, pr.display_name,
         count(pl.id) filter (where pl.tier = 'main'), count(pl.id), count(pl.id) filter (where v.verified),
         pr.id = auth.uid()
  from public.profiles pr
  left join public.visits v on v.user_id = pr.id
  left join public.places pl on pl.id = v.place_id
       and (p_category is null or pl.category_id = p_category)
       and (p_region is null or pl.region_id = p_region)
  where (pr.is_public or pr.id = auth.uid())
    and (p_scope <> 'following' or pr.id = auth.uid()
         or pr.id in (select f.followee_id from public.follows f where f.follower_id = auth.uid()))
  group by pr.id
  order by 4 desc, 5 desc, pr.username
  limit least(greatest(p_limit, 1), 500);
$$;

-- Verejný profil: návštevy s príznakom overenia
create or replace function public.public_profile(p_username text)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'id', pr.id, 'username', pr.username, 'display_name', pr.display_name, 'is_public', pr.is_public,
    'followers', (select count(*) from public.follows f where f.followee_id = pr.id),
    'following', (select count(*) from public.follows f where f.follower_id = pr.id),
    'i_follow', exists (select 1 from public.follows f where f.follower_id = auth.uid() and f.followee_id = pr.id),
    'visits', coalesce((select jsonb_agg(jsonb_build_array(v.place_id, v.visited_on, v.verified)) from public.visits v where v.user_id = pr.id), '[]'::jsonb))
  from public.profiles pr
  where pr.username = lower(p_username) and (pr.is_public or pr.id = auth.uid());
$$;
