# Been Slovensko

Webová appka v štýle **Been** pre zaujímavosti Slovenska. Zaznač si hrady, jaskyne, drevené kostolíky, vodopády, UNESCO lokality a ďalšie miesta, ktoré si navštívil, a sleduj pokrok podľa kategórie, kraja a vo výzvach.

**Naživo:** https://been-slovensko.vercel.app

## Funkcie
- Mapa Slovenska s krajmi podľa pokroku; po priblížení podklad Freemap (turistická mapa, ortofoto) alebo OpenStreetMap a značky s piktogramami.
- 17 kategórií, hlavný zoznam **350 známych miest** a 615 bonusových (predvolene skryté).
- Mobil: výsuvný panel so zoznamom a detailom nad mapou. Počítač: zoznam vľavo, detail vpravo.
- Detail miesta: fotky z Wikimedie, popis zo sk Wikipédie, otváracie hodiny, overenie polohou, „Chcem navštíviť“, súkromný denník.
- Pokrok: kraje „potlačené“ modrotlačou, míľniky, kategórie, výzvy, odznaky, obrázok na zdieľanie.
- **Môj rok** (`/rok/2026`): prehľad roka s obrázkom na zdieľanie.
- Účet cez e-mailový odkaz (Supabase Auth), synchronizácia, režim hosťa, verejný profil `/u/<meno>`, sledovanie, porovnanie, rebríček.
- PWA: inštalácia na plochu, offline cache. Keď Supabase neodpovedá, katalóg sa načíta zo zálohy v `public/data`.

## Technológie
Vite + React + TypeScript, Leaflet, vite-plugin-pwa · Supabase (Postgres + PostGIS, Auth, RLS) · Vercel.

## Vývoj
```bash
npm install
cp .env.example .env.local   # verejné (publishable) hodnoty
npm run dev
```

## Dizajn (modrotlač)
- `src/index.css` – farby, písma a spoločné prvky (svetlý aj tmavý režim), `src/fonts.css` – Podkova a Golos Text.
- `src/lib/ornament.ts` – kvety, pásy, medailóny a vzory krajov ako SVG cesty; kreslí ich React aj canvas.
- `src/lib/catIcons.ts` – piktogramy kategórií, `src/components/Icon.tsx` – ikony rozhrania.
- `scripts/brand.mjs` → `public/icon.svg`, `scripts/og` → `public/og.png`.
- `scripts/snapshot.mjs` – pri builde obnoví zálohu katalógu v `public/data`.

## Dátum návštevy
`visits.visited_on` je presný deň, `visits.visited_year` rok, keď deň nepoznáme. Do 23. 12. 2026 appka pri odškrtnutí sama zapísala dnešný deň; také dátumy (`visited_on` = deň `created_at`) appka berie ako neznáme.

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
