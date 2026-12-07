-- Been Slovensko: schéma
create extension if not exists postgis with schema extensions;

-- ---------- katalóg ----------
create table public.regions (
  id smallint primary key,
  slug text unique not null,
  name text not null,
  geom extensions.geometry(MultiPolygon, 4326),
  geojson jsonb
);

create table public.categories (
  id text primary key,
  name text not null,
  icon text,
  color text,
  sort smallint not null default 0
);

create table public.places (
  id integer generated always as identity primary key,
  slug text unique not null,
  name text not null,
  category_id text not null references public.categories,
  subtype text,
  tier text not null check (tier in ('main', 'bonus')),
  region_id smallint not null references public.regions,
  municipality text,
  lat double precision not null,
  lon double precision not null,
  geom extensions.geometry(Point, 4326) generated always as (extensions.st_setsrid(extensions.st_makepoint(lon, lat), 4326)) stored,
  description text,
  wikipedia_url text,
  wikidata text unique,
  osm_ref text,
  sitelinks integer not null default 0,
  unesco boolean not null default false,
  updated_at timestamptz not null default now()
);
create index places_geom_idx on public.places using gist (geom);
create index places_cat_tier_idx on public.places (category_id, tier);
create index places_region_tier_idx on public.places (region_id, tier);

create table public.challenges (
  id text primary key,
  name text not null,
  description text,
  icon text,
  sort smallint not null default 0
);
create table public.challenge_places (
  challenge_id text references public.challenges on delete cascade,
  place_id integer references public.places on delete cascade,
  primary key (challenge_id, place_id)
);
create index on public.challenge_places (place_id);

-- ---------- používatelia ----------
create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  username text unique not null check (username ~ '^[a-z0-9_.-]{3,30}$'),
  display_name text check (char_length(display_name) <= 60),
  is_public boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.visits (
  user_id uuid not null references public.profiles on delete cascade,
  place_id integer not null references public.places on delete cascade,
  visited_on date,
  note text check (char_length(note) <= 500),
  created_at timestamptz not null default now(),
  primary key (user_id, place_id)
);
create index on public.visits (place_id);

create table public.follows (
  follower_id uuid not null references public.profiles on delete cascade,
  followee_id uuid not null references public.profiles on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, followee_id),
  check (follower_id <> followee_id)
);
create index on public.follows (followee_id);

-- profil sa vytvorí automaticky pri registrácii
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare base text; candidate text; n int := 0;
begin
  base := lower(regexp_replace(split_part(coalesce(new.email, 'cestovatel'), '@', 1), '[^a-zA-Z0-9_.-]', '', 'g'));
  if char_length(base) < 3 then base := 'cestovatel'; end if;
  base := left(base, 24);
  candidate := base;
  while exists (select 1 from public.profiles where username = candidate) loop
    n := n + 1; candidate := base || n::text;
  end loop;
  insert into public.profiles (id, username, display_name) values (new.id, candidate, null);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- RLS ----------
alter table public.regions enable row level security;
alter table public.categories enable row level security;
alter table public.places enable row level security;
alter table public.challenges enable row level security;
alter table public.challenge_places enable row level security;
alter table public.profiles enable row level security;
alter table public.visits enable row level security;
alter table public.follows enable row level security;

create policy "katalog citanie" on public.regions for select using (true);
create policy "katalog citanie" on public.categories for select using (true);
create policy "katalog citanie" on public.places for select using (true);
create policy "katalog citanie" on public.challenges for select using (true);
create policy "katalog citanie" on public.challenge_places for select using (true);

create policy "profily citanie" on public.profiles for select
  using (is_public or id = (select auth.uid()));
create policy "profil uprava" on public.profiles for update
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "navstevy citanie" on public.visits for select
  using (user_id = (select auth.uid())
         or exists (select 1 from public.profiles p where p.id = visits.user_id and p.is_public));
create policy "navstevy pridanie" on public.visits for insert with check (user_id = (select auth.uid()));
create policy "navstevy uprava" on public.visits for update
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "navstevy mazanie" on public.visits for delete using (user_id = (select auth.uid()));

create policy "sledovanie citanie" on public.follows for select
  using (follower_id = (select auth.uid()) or followee_id = (select auth.uid())
         or exists (select 1 from public.profiles p where p.id = follows.followee_id and p.is_public));
create policy "sledovanie pridanie" on public.follows for insert with check (follower_id = (select auth.uid()));
create policy "sledovanie mazanie" on public.follows for delete using (follower_id = (select auth.uid()));

-- katalóg len na čítanie pre klientov
revoke insert, update, delete on public.regions, public.categories, public.places, public.challenges, public.challenge_places from anon, authenticated;
revoke insert, delete on public.profiles from anon, authenticated;
revoke all on public.visits, public.follows from anon;
grant select on public.visits, public.follows to anon;

-- ---------- RPC ----------
-- všetky dáta katalógu jedným volaním (kešuje service worker)
create or replace function public.app_data() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'categories', (select jsonb_agg(c order by c.sort) from public.categories c),
    'regions', (select jsonb_agg(jsonb_build_object('id', r.id, 'slug', r.slug, 'name', r.name) order by r.id) from public.regions r),
    'places', (select jsonb_agg(jsonb_build_array(p.id, p.slug, p.name, p.category_id, p.tier, p.region_id, p.municipality,
                                                  round(p.lat::numeric, 5), round(p.lon::numeric, 5), p.unesco, p.subtype, p.wikipedia_url)
                                order by p.tier, p.sitelinks desc) from public.places p),
    'challenges', (select jsonb_agg(jsonb_build_object('id', ch.id, 'name', ch.name, 'description', ch.description, 'icon', ch.icon,
                     'places', (select jsonb_agg(cp.place_id) from public.challenge_places cp where cp.challenge_id = ch.id)) order by ch.sort)
                   from public.challenges ch)
  );
$$;

create or replace function public.regions_geojson() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object('type', 'FeatureCollection', 'features', jsonb_agg(jsonb_build_object(
    'type', 'Feature', 'id', r.id, 'properties', jsonb_build_object('id', r.id, 'name', r.name), 'geometry', r.geojson)))
  from public.regions r;
$$;

create or replace function public.place_detail(p_id integer) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select to_jsonb(p) - 'geom' from public.places p where p.id = p_id;
$$;

-- rebríček: verejné profily (+ ja), voliteľne len ľudia, ktorých sledujem
create or replace function public.leaderboard(p_scope text default 'all', p_limit int default 100)
returns table (user_id uuid, username text, display_name text, main_count bigint, total_count bigint, is_me boolean)
language sql stable security definer set search_path = '' as $$
  select pr.id, pr.username, pr.display_name,
         count(v.place_id) filter (where pl.tier = 'main'), count(v.place_id),
         pr.id = auth.uid()
  from public.profiles pr
  left join public.visits v on v.user_id = pr.id
  left join public.places pl on pl.id = v.place_id
  where (pr.is_public or pr.id = auth.uid())
    and (p_scope <> 'following' or pr.id = auth.uid()
         or pr.id in (select f.followee_id from public.follows f where f.follower_id = auth.uid()))
  group by pr.id
  order by 4 desc, 5 desc, pr.username
  limit least(greatest(p_limit, 1), 500);
$$;

-- verejný profil podľa mena
create or replace function public.public_profile(p_username text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', pr.id, 'username', pr.username, 'display_name', pr.display_name, 'is_public', pr.is_public,
    'followers', (select count(*) from public.follows f where f.followee_id = pr.id),
    'following', (select count(*) from public.follows f where f.follower_id = pr.id),
    'i_follow', exists (select 1 from public.follows f where f.follower_id = auth.uid() and f.followee_id = pr.id),
    'visits', coalesce((select jsonb_agg(jsonb_build_array(v.place_id, v.visited_on)) from public.visits v where v.user_id = pr.id), '[]'::jsonb))
  from public.profiles pr
  where pr.username = lower(p_username) and (pr.is_public or pr.id = auth.uid());
$$;

-- hľadanie ľudí na sledovanie
create or replace function public.search_profiles(p_q text) returns table (username text, display_name text)
language sql stable security definer set search_path = '' as $$
  select pr.username, pr.display_name from public.profiles pr
  where pr.is_public and char_length(p_q) >= 2
    and (pr.username ilike '%' || p_q || '%' or pr.display_name ilike '%' || p_q || '%')
  order by pr.username limit 20;
$$;

revoke execute on function public.handle_new_user() from anon, authenticated, public;
grant execute on function public.app_data(), public.regions_geojson(), public.place_detail(integer),
  public.leaderboard(text, int), public.public_profile(text), public.search_profiles(text) to anon, authenticated;
