import type { Place } from './data'

// Piktogramy pre výzvy a odznaky (v databáze sú emoji, tie na každom telefóne vyzerajú inak).
const CHALLENGE: Record<string, string> = {
  unesco: 'unesco_ine', 'tatranske-stity': 'vrcholy', 'strechy-pohori': 'vrcholy', 'spristupnene-jaskyne': 'jaskyne', 'hrady-povazia': 'hrady',
  'drevene-chramy-vychodu': 'drevene_kostoly', kupele: 'kupele', 'pamiatkove-rezervacie': 'historicke', nadrze: 'nadrze', 'tatranske-plesa': 'plesa',
  'divy-prirody': 'prirodne', 'termalny-okruh': 'termaly',
}
const BADGE: Record<string, string> = {
  'hradny-pan': 'hrady', jaskyniar: 'jaskyne', horal: 'vrcholy', putnik: 'drevene_kostoly', vodnik: 'vodopady', vyhlad: 'rozhladne', kupelnik: 'kupele',
  plesovy: 'plesa', divy: 'prirodne', mestan: 'historicke', technik: 'technicke', unesco: 'unesco_ine', 'pan-kraja': 'zamky', bonus: 'zruceniny', vikendovka: 'skanzeny',
}
export const challengeCat = (id: string) => CHALLENGE[id] ?? 'hrady'
export const badgeCat = (id: string) => BADGE[id] ?? 'hrady'

/** Krátky názov kategórie v jednotnom čísle do popisu miesta. */
const ONE: Record<string, string> = {
  hrady: 'Hrad', zruceniny: 'Hradná zrúcanina', zamky: 'Zámok', historicke: 'Mesto', vrcholy: 'Vrchol', jaskyne: 'Jaskyňa', drevene_kostoly: 'Drevený kostolík',
  vodopady: 'Vodopád', nadrze: 'Vodná nádrž', rozhladne: 'Rozhľadňa', kupele: 'Kúpele', skanzeny: 'Skanzen', technicke: 'Technická pamiatka', unesco_ine: 'Lokalita UNESCO',
  plesa: 'Pleso', prirodne: 'Prírodný úkaz', termaly: 'Termálne kúpalisko',
}
export function catOne(p: Place) {
  if (p.cat === 'zamky' && /kaštieľ/i.test(p.name)) return 'Kaštieľ'
  if (p.cat === 'plesa' && !/pleso|plieska|plesá/i.test(p.name)) return 'Jazero'
  if (p.cat === 'kupele') return /^kúpele/i.test(p.name) ? '' : 'Kúpele'
  return ONE[p.cat] ?? ''
}

/** Krátke názvy kategórií tam, kde je málo miesta. */
const SHORT: Record<string, string> = {
  zruceniny: 'Zrúcaniny', zamky: 'Zámky', historicke: 'Mestá', drevene_kostoly: 'Kostolíky', nadrze: 'Nádrže', technicke: 'Technika', unesco_ine: 'UNESCO', plesa: 'Plesá', prirodne: 'Úkazy', termaly: 'Termály',
}
export const catShort = (c: { id: string; name: string }) => SHORT[c.id] ?? c.name
