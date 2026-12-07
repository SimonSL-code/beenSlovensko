# Been Slovensko

Webová appka v štýle **Been** pre zaujímavosti Slovenska. Zaznač si hrady, jaskyne, drevené kostolíky, vodopády, UNESCO lokality a ďalšie miesta, ktoré si navštívil, a sleduj pokrok podľa kategórie, kraja a vo výzvach.

**Naživo:** https://been-slovensko.vercel.app

## Funkcie
- Mapa (Leaflet) s podkladmi Freemap turistická mapa, ortofoto (GKÚ/NLC), OpenStreetMap. Na mobile mapa hore, zoznam dole.
- 12 kategórií, hlavný zoznam **254 známych miest** + ~450 bonusových (predvolene skryté).
- Detail miesta: kategória, obec, kraj, popis zo sk Wikipédie, odkazy (Wikipédia, Freemap, navigácia), tlačidlo „Bol som tu“ s dátumom.
- Pokrok podľa kategórie a kraja, míľniky 10/25/50/100/150/200/250, výzvy (UNESCO, sprístupnené jaskyne, Hrady Považia, Drevené chrámy východu, Kúpele, Pamiatkové rezervácie).
- Účet cez e-mailový odkaz (Supabase Auth), synchronizácia mobil/PC, režim hosťa (návštevy v zariadení sa po prihlásení prenesú), verejný profil `/u/<meno>`, sledovanie, rebríček.
- PWA: inštalácia na plochu, offline cache dát a dlaždíc.

## Technológie
Vite + React + TypeScript, Leaflet, vite-plugin-pwa · Supabase (Postgres + PostGIS, Auth, RLS) · Vercel.

## Vývoj
```bash
npm install
cp .env.example .env.local   # verejné (publishable) hodnoty
npm run dev
```

## Databáza (`supabase/`)
- `migrations/001_schema.sql` – tabuľky `regions`, `categories`, `places`, `challenges`, `challenge_places`, `profiles`, `visits`, `follows`, RLS a RPC (`app_data`, `regions_geojson`, `place_detail`, `leaderboard`, `public_profile`, `search_profiles`).
- `migrations/002_invoker_functions.sql`
- `import.sql` – import `export.json` cez `http` extension do schémy `import`.
- `003_data_fixes.sql` – ručné opravy po importe.

## Dáta (`data-pipeline/`)
1. `extract.py` – Geofabrik `slovakia-latest.osm.pbf` → kandidáti (pyosmium + shapely), hranice krajov (admin_level=4) a obcí (admin_level=8).
2. `enrich.py` – Wikidata: počet jazykových verzií (sitelinks), typ (P31), UNESCO (P1435), sk článok; doplnenie položiek len z Wikidata.
3. `select_places.py` – kategorizácia, deduplikácia (rovnaké QID alebo rovnaký názov do 2 km), kraj a obec.
4. `finalize.py` – prahy známosti, kurátorské zoznamy (kúpele, historické mestá, technické pamiatky, UNESCO), popisy zo sk Wikipédie, výzvy → `export.json`.

**Kritériá hlavného zoznamu:** hrady ≥3 jazykové verzie + sk článok · zrúceniny ≥4 + sk · zámky/kaštiele ≥5 + sk · drevené kostolíky ≥3 + sk · vodopády ≥3 · rozhľadne ≥2 · jaskyne = sprístupnené + ≥6 · kúpele, historické mestá, technické pamiatky, UNESCO = kurátorský zoznam.

Zdroje: © prispievatelia OpenStreetMap (ODbL), Wikidata (CC0), Wikipédia (CC BY-SA 4.0), Freemap Slovakia.
