import type { AppData } from './data'

// Jednoduchá projekcia pre Slovensko (rovnoobdĺžniková so skrátením dĺžky cos 48.7°)
const LON0 = 16.8
const LAT1 = 49.65
const KX = Math.cos((48.7 * Math.PI) / 180)
export const SK_W = (22.6 - LON0) * KX
export const SK_H = LAT1 - 47.7

export function project(lon: number, lat: number, scale: number): [number, number] {
  return [(lon - LON0) * KX * scale, (LAT1 - lat) * scale]
}

type Ring = number[][]
type Geom = { type: 'Polygon'; coordinates: Ring[] } | { type: 'MultiPolygon'; coordinates: Ring[][] }
export type RegionShape = { id: number; name: string; rings: [number, number][][]; label: [number, number] }

/** Kraje ako zoznam prstencov v pixeloch pre danú šírku. */
export function regionShapes(geo: GeoJSON.FeatureCollection, width: number): RegionShape[] {
  const scale = width / SK_W
  return geo.features.map((f) => {
    const g = f.geometry as unknown as Geom
    const polys: Ring[][] = g.type === 'Polygon' ? [g.coordinates] : g.coordinates
    const rings = polys.flatMap((poly) => poly.map((ring) => ring.map(([lon, lat]) => project(lon, lat, scale))))
    // štítok: plošné ťažisko najväčšieho prstenca
    const outer = polys.map((p) => p[0]).sort((a, b) => b.length - a.length)[0]
    let A = 0
    let cx = 0
    let cy = 0
    for (let i = 0, j = outer.length - 1; i < outer.length; j = i++) {
      const [x0, y0] = outer[j]
      const [x1, y1] = outer[i]
      const f = x0 * y1 - x1 * y0
      A += f
      cx += (x0 + x1) * f
      cy += (y0 + y1) * f
    }
    const label = project(cx / (3 * A), cy / (3 * A), scale)
    const props = (f.properties ?? {}) as { id: number; name: string }
    return { id: Number(props.id ?? f.id), name: props.name, rings, label }
  })
}

export function shapePath(s: RegionShape) {
  return s.rings.map((r) => 'M' + r.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join('L') + 'Z').join('')
}

/** Farba podľa percenta: 0 % béžová → 50 % zlatá → 100 % lesná zelená. */
export function progressColor(pct: number) {
  const stops: [number, [number, number, number]][] = [
    [0, [236, 230, 216]],
    [1, [244, 222, 160]],
    [50, [224, 165, 38]],
    [100, [31, 77, 58]],
  ]
  const p = Math.max(0, Math.min(100, pct))
  for (let i = 1; i < stops.length; i++) {
    const [p1, c1] = stops[i]
    const [p0, c0] = stops[i - 1]
    if (p <= p1) {
      const t = p1 === p0 ? 1 : (p - p0) / (p1 - p0)
      const c = c0.map((v, k) => Math.round(v + (c1[k] - v) * t))
      return `rgb(${c[0]},${c[1]},${c[2]})`
    }
  }
  return 'rgb(31,77,58)'
}

/** Pokrok v jednotlivých krajoch (len hlavný zoznam). */
export function regionProgress(data: AppData, visited: Set<number>) {
  const res = new Map<number, { done: number; total: number; pct: number }>()
  for (const r of data.regions) res.set(r.id, { done: 0, total: 0, pct: 0 })
  for (const p of data.places) {
    if (p.tier !== 'main') continue
    const r = res.get(p.region)
    if (!r) continue
    r.total++
    if (visited.has(p.id)) r.done++
  }
  for (const r of res.values()) r.pct = r.total ? Math.round((r.done / r.total) * 100) : 0
  return res
}

export function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 6371
  const dLat = ((lat2 - lat1) * Math.PI) / 180
  const dLon = ((lon2 - lon1) * Math.PI) / 180
  const a = Math.sin(dLat / 2) ** 2 + Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(a))
}

export const fmtKm = (km: number) => (km < 1 ? `${Math.round(km * 1000)} m` : km < 10 ? `${km.toFixed(1).replace('.', ',')} km` : `${Math.round(km)} km`)

export const CHECKIN_RADIUS_KM = 0.5

export function getPosition(): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) return reject(new Error('Prehliadač nepodporuje polohu'))
    navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 })
  })
}
