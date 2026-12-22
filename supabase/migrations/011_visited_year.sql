-- Rok návštevy pre ľudí, ktorí si presný deň nepamätajú („tento rok“, Môj rok 2026).
-- Ak je vyplnený visited_on, platí ten; visited_year sa používa len pri visited_on is null.
alter table public.visits
  add column if not exists visited_year smallint
  check (visited_year between 1900 and 2100);

comment on column public.visits.visited_year is 'Rok návštevy, keď presný deň (visited_on) nie je známy';
