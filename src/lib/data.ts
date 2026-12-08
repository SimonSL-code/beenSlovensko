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

export async function loadAppData(): Promise<AppData> {
  const { data, error } = await sb.rpc('app_data')
  if (error) throw error
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(data))
  } catch {
    /* plné úložisko – nevadí */
  }
  return build(data as Raw)
}

const detailCache = new Map<number, PlaceDetail>()
export async function loadPlaceDetail(id: number, base: Place): Promise<PlaceDetail> {
  const hit = detailCache.get(id)
  if (hit) return hit
  const { data, error } = await sb.rpc('place_detail', { p_id: id })
  if (error) throw error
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
  regionsGeo ??= Promise.resolve(sb.rpc('regions_geojson')).then(({ data, error }) => {
    if (error) throw error
    return data as GeoJSON.FeatureCollection
  })
  return regionsGeo
}

export const today = () => new Date().toISOString().slice(0, 10)
export const fmtDate = (d: string | null | undefined) => (d ? new Date(d + 'T12:00:00').toLocaleDateString('sk-SK') : '')
export const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0)

export function norm(s: string) {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
}

export const MILESTONES = [10, 25, 50, 100, 150, 200, 250]
