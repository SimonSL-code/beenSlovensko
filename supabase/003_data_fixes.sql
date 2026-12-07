-- Ručné opravy po importe (dec 2026)
delete from public.places where name in ('Hrad Väznica Leopoldov','Hrad Banícka a lesnícka akadémia (súbor budov)','Hrad Reduta (Bratislava)','Paluďaiho palác (Pražská)','Protiturecká pevnosť (Komárno)');
update public.places set name='Komárňanské pevnosti' where name='Hrad Fortifikačný systém mesta Komárno';
update public.places set category_id='hrady', name='Hrad Krásna Hôrka' where name='Krásna Hôrka';
update public.places set name='Kaštieľ Borša' where name='Borša';
update public.places set name='Kaštieľ Eberhard' where name='Eberhard';
update public.places set tier='bonus' where category_id='rozhladne' and tier='main' and sitelinks < 2;
update public.places set tier='bonus', unesco=false where category_id='jaskyne' and name in ('Hrušovská jaskyňa','Drienovská jaskyňa','Obrovská priepasť','Diviačia priepasť','Skalistý potok','Snežná diera');
update public.places set name='Chrám Prenesenia ostatkov sv. Mikuláša (Ruská Bystrá)' where name='Chrám Prenesenia ostatkov svätého Mikuláša';
delete from public.challenge_places where challenge_id='unesco';
insert into public.challenge_places (challenge_id, place_id) select 'unesco', id from public.places where unesco and tier='main';
-- popisy odrezané v dátume ("… vyhlásenej 22.")
update public.places set description = regexp_replace(description, '^(.*[.!?])\s[^.!?]*\s\d{1,2}\.$', '\1') where description ~ '\s\d{1,2}\.$' and description ~ '^.*[.!?]\s[^.!?]*\s\d{1,2}\.$';
update public.places set description = regexp_replace(description, '\s\d{1,2}\.$', '…') where description ~ '\s\d{1,2}\.$';
