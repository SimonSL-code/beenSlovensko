import { sb } from './supabase'

export type Category = { id: string; name: string; icon: string; color: string; sort: number }
export type Region = { id: number; slug: string; name: string }
export type Place = {
  id: number
  slug: string
  name: string
  cat: string
  tier: 'main' | 'bonus'
  region: number
  obec: string | null
  lat: number
  lon: number
  unesco: boolean
  subtype: string | null
  wiki: string | null
}
export type Challenge = { id: string; name: string; description: string; icon: string; places: number[] }
export type AppData = {
  categories: Category[]
  regions: Region[]
  places: Place[]
  challenges: Challenge[]
  byId: Map<number, Place>
  bySlug: Map<string, Place>
  catById: Map<string, Category>
  regionById: Map<number, Region>
}
export type PlaceDetail = Place & {
  description: string | null
  wikidata: string | null
  osm_ref: string | null
  opening_hours?: string | null
  fee?: string | null
  website?: string | null
  phone?: string | null
}

type RawPlace = [number, string, string, string, 'main' | 'bonus', number, string | null, number, number, boolean, string | null, string | null]
type Raw = { categories: Category[]; regions: Region[]; places: RawPlace[]; challenges: (Omit<Challenge, 'places'> & { places: number[] | null })[] }

const LS_KEY = 'bs-app-data-v1'

function build(raw: Raw): AppData {
  const places: Place[] = raw.places.map((r) => ({
    id: r[0], slug: r[1], name: r[2], cat: r[3], tier: r[4], region: r[5], obec: r[6], lat: Number(r[7]), lon: Number(r[8]),
    unesco: r[9], subtype: r[10], wiki: r[11],
  }))
  return {
    categories: raw.categories,
    regions: raw.regions,
    places,
    challenges: raw.challenges.map((c) => ({ ...c, places: c.places ?? [] })),
    byId: new Map(places.map((p) => [p.id, p])),
    bySlug: new Map(places.map((p) => [p.slug, p])),
    catById: new Map(raw.categories.map((c) => [c.id, c])),
    regionById: new Map(raw.regions.map((r) => [r.id, r])),
  }
}

export function cachedAppData(): AppData | null {
  try {
    const s = localStorage.getItem(LS_KEY)
    return s ? build(JSON.parse(s)) : null
  } catch {
    return null
  }
}

// Záloha katalógu na Verceli (scripts/snapshot.mjs) – keď Supabase neodpovedá, appka ide ďalej.
const LIVE_TIMEOUT = 8000
async function backup<T>(name: 'app' | 'regions' | 'details'): Promise<T> {
  const r = await fetch(`/data/${name}.json`)
  if (!r.ok) throw new Error('Databáza ani záloha neodpovedajú')
  return r.json()
}

export async function loadAppData(): Promise<AppData> {
  const { data, error } = await sb.rpc('app_data').abortSignal(AbortSignal.timeout(LIVE_TIMEOUT))
  // dáta uložené v zariadení môžu byť novšie než záloha
  if (error) return cachedAppData() ?? build(await backup<Raw>('app'))
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(data))
  } catch {
    /* plné úložisko – nevadí */
  }
  return build(data as Raw)
}

type RawDetail = Partial<Pick<PlaceDetail, 'description' | 'wikidata' | 'osm_ref' | 'opening_hours' | 'fee' | 'website' | 'phone'>>
let detailsBackup: Promise<Record<string, RawDetail>> | null = null
function backupDetail(id: number) {
  detailsBackup ??= backup<Record<string, RawDetail>>('details').catch((e) => {
    detailsBackup = null
    throw e
  })
  return detailsBackup.then((all) => all[id])
}

const detailCache = new Map<number, PlaceDetail>()
export async function loadPlaceDetail(id: number, base: Place): Promise<PlaceDetail> {
  const hit = detailCache.get(id)
  if (hit) return hit
  const live = await sb.rpc('place_detail', { p_id: id }).abortSignal(AbortSignal.timeout(LIVE_TIMEOUT))
  const data: RawDetail | null | undefined = live.error ? await backupDetail(id) : live.data
  const d: PlaceDetail = {
    ...base,
    description: data?.description ?? null,
    wikidata: data?.wikidata ?? null,
    osm_ref: data?.osm_ref ?? null,
    opening_hours: data?.opening_hours ?? null,
    fee: data?.fee ?? null,
    website: data?.website ?? null,
    phone: data?.phone ?? null,
  }
  detailCache.set(id, d)
  return d
}

let regionsGeo: Promise<GeoJSON.FeatureCollection> | null = null
export function loadRegionsGeo() {
  regionsGeo ??= Promise.resolve(sb.rpc('regions_geojson').abortSignal(AbortSignal.timeout(LIVE_TIMEOUT)))
    .then(({ data, error }) => (error ? backup<GeoJSON.FeatureCollection>('regions') : (data as GeoJSON.FeatureCollection)))
    .catch((e) => {
      regionsGeo = null
      throw e
    })
  return regionsGeo
}

/** Deň v miestnom čase, RRRR-MM-DD (toISOString by po polnoci vrátil včerajšok). */
export const localDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export const today = () => localDay(new Date())
export const fmtDate = (d: string | null | undefined) => (d ? new Date(d + 'T12:00:00').toLocaleDateString('sk-SK') : '')
export const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0)

export function norm(s: string) {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
}

export const MILESTONES = [10, 25, 50, 100, 150, 200, 250, 300, 350]

/** Skloňovanie: plural(3, ['miesto', 'miesta', 'miest']) */
export const plural = (n: number, f: [string, string, string]) => (n === 1 ? f[0] : n >= 2 && n <= 4 ? f[1] : f[2])
export const visitWhen = (v: { date: string | null; year?: number | null } | undefined) => (v?.date ? fmtDate(v.date) : v?.year ? `rok ${v.year}` : '')
