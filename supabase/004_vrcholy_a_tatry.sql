-- Kategória Vrcholy: 7 tatranských štítov so značkou + najvyššie značené vrcholy pohorí
-- (súradnice z projektu Vrcholová kniha), tatranské vodopády okrem Skoku a Studeného potoka do bonusu,
-- výzvy "7 tatranských štítov" a "Strechy pohorí". Popisy a Wikidata QID načítané z sk Wikipédie cez http extension.
-- Plné znenie viď migrácie 004_vrcholy a 005_tatry_vyzvy v Supabase projekte zaujimavosti.
update public.places set tier = 'bonus'
where category_id = 'vodopady' and tier = 'main' and lat > 49.1 and lon between 19.6 and 20.4
  and name not in ('Skok', 'Vodopády Studeného potoka');
