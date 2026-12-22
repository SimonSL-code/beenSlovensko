Náhľadový obrázok pre zdieľanie odkazu (Open Graph, 1200×630).

Používa rovnaké ornamenty (`src/lib/ornament.ts`), hranice krajov (`public/data/regions.json`) a písma ako appka.
Potrebuje `playwright-core` (nie je medzi závislosťami, stačí `npm i --no-save playwright-core`) a Chrome:

`CHROME=/usr/bin/google-chrome node --experimental-strip-types scripts/og/og.mjs`
