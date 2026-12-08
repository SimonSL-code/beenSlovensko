Náhľadový obrázok pre zdieľanie odkazu (Open Graph, 1200×630).

- `data.json` – zjednodušené hranice krajov (SVG cesty v pixeloch, šírka mapy ~600 px) a body hlavného zoznamu `x,y,farba`,
  vygenerované SQL dotazom nad Supabase (ST_SimplifyPreserveTopology 0.015°, projekcia lon·cos(48.7°)).
- `node scripts/og/og.mjs` → `public/og.png`
