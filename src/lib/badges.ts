import type { AppData } from './data'
import type { Visits } from './store'

export type Badge = { id: string; icon: string; name: string; desc: string; cur: number; target: number; got: boolean }

const season = (d: string) => {
  const m = Number(d.slice(5, 7))
  return m <= 2 || m === 12 ? 0 : m <= 5 ? 1 : m <= 8 ? 2 : 3
}

/** Odznaky počítané z návštev (hlavné aj bonusové miesta). */
export function computeBadges(data: AppData, visits: Visits): Badge[] {
  const ids = [...visits.keys()]
  const places = ids.map((id) => data.byId.get(id)).filter((p) => !!p)
  const inCat = (...cats: string[]) => places.filter((p) => cats.includes(p.cat)).length
  const regions = new Set(places.map((p) => p.region))
  const unesco = places.filter((p) => p.unesco).length
  const bonus = places.filter((p) => p.tier === 'bonus').length
  const verified = [...visits.values()].filter((v) => v.verified).length

  const perDay = new Map<string, number>()
  const seasons = new Set<number>()
  for (const v of visits.values()) {
    if (!v.date) continue
    perDay.set(v.date, (perDay.get(v.date) ?? 0) + 1)
    seasons.add(season(v.date))
  }
  const bestDay = Math.max(0, ...perDay.values())

  let bestRegionPct = 0
  for (const r of data.regions) {
    const all = data.places.filter((p) => p.tier === 'main' && p.region === r.id)
    if (!all.length) continue
    const d = all.filter((p) => visits.has(p.id)).length
    bestRegionPct = Math.max(bestRegionPct, Math.round((d / all.length) * 100))
  }
  const challengesDone = data.challenges.filter((c) => c.places.length && c.places.every((id) => visits.has(id))).length

  const defs: [string, string, string, string, number, number][] = [
    ['prvy-krok', '👣', 'Prvý krok', 'Označ prvé miesto', places.length, 1],
    ['hradny-pan', '🏰', 'Hradný pán', '10 hradov, zrúcanín či zámkov', inCat('hrady', 'zruceniny', 'zamky'), 10],
    ['jaskyniar', '🦇', 'Jaskyniar', '5 jaskýň', inCat('jaskyne'), 5],
    ['horal', '⛰️', 'Horal', '10 vrcholov', inCat('vrcholy'), 10],
    ['putnik', '⛪', 'Pútnik', '5 drevených kostolíkov', inCat('drevene_kostoly'), 5],
    ['vodnik', '💧', 'Vodník', '5 vodopádov alebo nádrží', inCat('vodopady', 'nadrze'), 5],
    ['vyhlad', '🗼', 'Na výhľade', '5 rozhľadní', inCat('rozhladne'), 5],
    ['kupelnik', '♨️', 'Kúpeľník', '3 kúpele alebo termálne kúpaliská', inCat('kupele', 'termaly'), 3],
    ['plesovy', '🏞️', 'Pri plese', '5 plies alebo jazier', inCat('plesa'), 5],
    ['divy', '🪨', 'Divy prírody', '5 tiesňav, roklín či skál', inCat('prirodne'), 5],
    ['mestan', '🏘️', 'Mešťan', '5 historických miest', inCat('historicke'), 5],
    ['technik', '⚙️', 'Technik', '5 technických pamiatok či skanzenov', inCat('technicke', 'skanzeny'), 5],
    ['unesco', '🌍', 'Svetové dedičstvo', '10 miest UNESCO', unesco, 10],
    ['vsade', '🧭', 'Všade bol', 'Aspoň 1 miesto v každom kraji', regions.size, data.regions.length],
    ['pan-kraja', '👑', 'Pán kraja', 'Polovica miest v jednom kraji', bestRegionPct, 50],
    ['overeny', '📍', 'Overený cestovateľ', '10 check-inov polohou', verified, 10],
    ['vikendovka', '🎒', 'Nabitý deň', '4 miesta v jeden deň', bestDay, 4],
    ['celorocny', '📅', 'Celoročný', 'Návštevy vo všetkých 4 ročných obdobiach', seasons.size, 4],
    ['bonus', '💎', 'Lovec bonusov', '10 bonusových miest', bonus, 10],
    ['vyzva', '🏆', 'Víťaz výzvy', 'Dokonči celú výzvu', challengesDone, 1],
  ]
  return defs.map(([id, icon, name, desc, cur, target]) => ({ id, icon, name, desc, cur: Math.min(cur, target), target, got: cur >= target }))
}
