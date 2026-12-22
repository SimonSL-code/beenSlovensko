import type { AppData, Place } from './data'
import { catShort } from './labels'
import { distanceKm, fmtKm } from './geo'
import { plural } from './data'
import type { Visit, Visits } from './store'

export const yearOf = (v: Visit) => (v.date ? Number(v.date.slice(0, 4)) : (v.year ?? null))
/** V januári sa ešte pozeráme na minulý rok. */
export const currentRecapYear = (d = new Date()) => (d.getMonth() === 0 ? d.getFullYear() - 1 : d.getFullYear())

export type YearFact = { title: string; text: string }
export type YearStats = { year: number; places: Place[]; facts: YearFact[] }

/** „Východná Vysoká“ má v poli obce „Vysoké Tatry · 2429 m“. */
const elevation = (p: Place) => Number(/(\d{3,4}) m\b/.exec(p.obec ?? '')?.[1] ?? 0)
const spot = (p: Place) => p.obec?.split(' · ')[0] ?? p.name
const top = <T,>(xs: T[]) => {
  const m = new Map<T, number>()
  for (const x of xs) m.set(x, (m.get(x) ?? 0) + 1)
  return [...m].sort((a, b) => b[1] - a[1])[0]
}

export function yearStats(data: AppData, visits: Visits, year: number): YearStats {
  const rows = [...visits].filter(([, v]) => yearOf(v) === year).map(([id, v]) => ({ p: data.byId.get(id)!, v })).filter((x) => x.p)
  const places = rows.map((x) => x.p)
  const facts: YearFact[] = []
  if (places.length) {
    const [cat, nc] = top(places.map((p) => p.cat))
    if (nc > 1) facts.push({ title: catShort(data.catById.get(cat)!), text: `najčastejšia zastávka, ${nc}-krát` })
    const [reg, nr] = top(places.map((p) => p.region))
    facts.push({ title: data.regionById.get(reg)!.name, text: places.length > 1 ? `${nr} ${plural(nr, ['miesto', 'miesta', 'miest'])}, najviac zo všetkých` : 'tu to začalo' })
    const peak = [...places].sort((a, b) => elevation(b) - elevation(a))[0]
    if (elevation(peak)) facts.push({ title: `${elevation(peak).toLocaleString('sk-SK')} metrov`, text: `najvyššie, ${peak.name}` })
    let far: [Place, Place, number] | null = null
    for (let i = 0; i < places.length; i++)
      for (let j = i + 1; j < places.length; j++) {
        const d = distanceKm(places[i].lat, places[i].lon, places[j].lat, places[j].lon)
        if (!far || d > far[2]) far = [places[i], places[j], d]
      }
    if (far && far[2] > 5) facts.push({ title: fmtKm(far[2]), text: `najďalej od seba, ${spot(far[0])} a ${spot(far[1])}` })
    const day = top(rows.filter((x) => x.v.date).map((x) => x.v.date!))
    if (day && day[1] > 1)
      facts.push({ title: new Date(day[0] + 'T12:00:00').toLocaleDateString('sk-SK', { day: 'numeric', month: 'long' }), text: `najnabitejší deň, ${day[1]} ${plural(day[1], ['miesto', 'miesta', 'miest'])}` })
    const un = places.filter((p) => p.unesco).length
    if (un) facts.push({ title: `${un}-krát UNESCO`, text: 'zo zoznamu svetového dedičstva' })
  }
  return { year, places, facts: facts.slice(0, 4) }
}
