import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { MarkerClusterGroup } from 'leaflet.markercluster'
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { catIcon } from '../lib/catIcons'
import { loadRegionsGeo, visitWhen, type AppData, type Place } from '../lib/data'
import { regionProgress } from '../lib/geo'
import { printLevel } from '../lib/ornament'
import type { Visits } from '../lib/store'
import { resolvedTheme } from '../lib/theme'

export type Pad = { top: number; bottom: number; right?: number }
export type MapHandle = {
  focus: (p: Place, pad: Pad, zoom?: number) => void
  fitPlaces: (ps: Place[], pad: Pad) => void
  locate: (lat: number, lon: number, pad: Pad, zoom?: number) => void
  zoomBy: (d: number) => void
}

export const BASES = ['Turistická mapa', 'Ortofoto', 'OpenStreetMap'] as const
export type BaseName = (typeof BASES)[number]

type Props = {
  data: AppData
  places: Place[]
  visits: Visits
  version: number
  selectedId: number | null
  onSelect: (id: number) => void
  base: BaseName
  regionFill: boolean
  cluster: boolean
  me: { lat: number; lon: number; acc: number } | null
  wishlist: Set<number>
  initialPad: Pad
  /** Mierka len na počítači, na mobile by zavadzala. */
  scale: boolean
}

/** Od tohto priblíženia sa ukáže mapový podklad. Pod ním je len čistá mapa krajov. */
const TILE_ZOOM = 9
const SK_BOUNDS = L.latLngBounds([47.73, 16.83], [49.62, 22.57])
const retina = typeof devicePixelRatio !== 'undefined' && devicePixelRatio > 1
const FREEMAP = '&copy; <a href="https://www.freemap.sk">Freemap Slovakia</a>'
const OSM = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'

function makeBase(name: BaseName): L.TileLayer {
  const o = { minZoom: TILE_ZOOM, className: 'base-tiles' }
  if (name === 'Ortofoto') return L.tileLayer('https://ofmozaika.tiles.freemap.sk/{z}/{x}/{y}.jpg', { ...o, maxZoom: 20, maxNativeZoom: 19, attribution: `Ortofoto &copy; GKÚ, NLC (CC BY 4.0), ${FREEMAP}` })
  if (name === 'OpenStreetMap') return L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { ...o, maxZoom: 19 })
  return L.tileLayer(`https://outdoor.tiles.freemap.sk/{z}/{x}/{y}${retina ? '@2x' : ''}`, { ...o, maxZoom: 19, attribution: FREEMAP })
}

const THEME = {
  light: { ind: '#1b2c6b', on: '#ffffff', off: '#ffffff', line: '#5c73bd', icon: '#33499a', wish: '#c12b25', halo: '#ffffff', border: '#a9badf', tint: ['#f8fafe', '#edf2fb', '#dce5f7', '#c6d4f0', '#aabde6'] },
  dark: { ind: '#f0f4ff', on: '#141e45', off: '#141e45', line: '#8ea3e2', icon: '#dce5ff', wish: '#ff8f86', halo: '#1a2652', border: '#4a5fa6', tint: ['#1a2652', '#202e61', '#293a76', '#34488c', '#4258a6'] },
} as const

// ---------- značka s piktogramom kreslená na spoločné plátno ----------
type MarkOpts = L.CircleMarkerOptions & { cat: string; iconColor?: string; visited?: boolean }
type CanvasMark = L.CircleMarker & {
  options: MarkOpts
  _radius: number
  _point: L.Point
  _empty: () => boolean
  _renderer: { _drawing: boolean; _ctx: CanvasRenderingContext2D; _updateCircle: (l: unknown) => void }
}
const iconPaths = new Map<string, { p: Path2D; w?: number }[]>()
function iconPath(cat: string) {
  let v = iconPaths.get(cat)
  if (!v) iconPaths.set(cat, (v = catIcon(cat).map((x) => ({ p: new Path2D(x.d), w: x.w }))))
  return v
}
const IconMark = L.CircleMarker.extend({
  _updatePath(this: CanvasMark) {
    const r = this._renderer
    r._updateCircle(this)
    if (!r._drawing || this._empty() || this._radius < 9 || !this.options.iconColor) return
    const c = r._ctx
    const k = (this._radius * 1.22) / 24
    c.save()
    c.globalAlpha = 1
    c.translate(this._point.x - 12 * k, this._point.y - 12 * k)
    c.scale(k, k)
    c.fillStyle = c.strokeStyle = this.options.iconColor
    c.lineCap = c.lineJoin = 'round'
    c.setLineDash([])
    for (const { p, w } of iconPath(this.options.cat)) {
      if (w) {
        c.lineWidth = w
        c.stroke(p)
      } else c.fill(p, 'evenodd')
    }
    c.restore()
  },
}) as unknown as new (ll: L.LatLngExpression, o: MarkOpts) => L.CircleMarker

/** Polomer značky podľa priblíženia: zďaleka bodka, zblízka kruh s ikonou. */
function radius(zoom: number, visited: boolean, main: boolean, selected: boolean) {
  let r = zoom < 7 ? (visited ? 4 : 2.8) : zoom < 8 ? (visited ? 5.5 : 3.8) : zoom < 9 ? (visited ? 8 : 5.5) : zoom < 10 ? (visited ? 11 : 9.5) : zoom < 12 ? (visited ? 14 : 13) : 16
  if (!main) r *= 0.78
  return selected ? Math.max(r + 5, 17) : r
}

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

export const MapView = forwardRef<MapHandle, Props>(function MapView(
  { data, places, visits, version, selectedId, onSelect, base, regionFill, cluster, me, wishlist, initialPad, scale },
  ref,
) {
  const el = useRef<HTMLDivElement>(null)
  const map = useRef<L.Map | null>(null)
  const layer = useRef<L.LayerGroup | null>(null)
  const baseLayer = useRef<L.TileLayer | null>(null)
  const regionsLayer = useRef<L.GeoJSON | null>(null)
  const meLayer = useRef<L.LayerGroup | null>(null)
  const renderer = useRef<L.Canvas | null>(null)
  const markers = useRef(new Map<number, L.CircleMarker>())
  const onSelectRef = useRef(onSelect)
  onSelectRef.current = onSelect
  const [geoReady, setGeoReady] = useState(0)
  const [zoom, setZoom] = useState(7)
  const [theme, setTheme] = useState(resolvedTheme)
  // štýl sa mení len pri prechode medzi stupňami, nie pri každom zoome
  const step = Math.min(12, Math.max(6, Math.floor(zoom)))

  useEffect(() => {
    const h = (e: Event) => setTheme((e as CustomEvent<'light' | 'dark'>).detail)
    window.addEventListener('bs-theme', h)
    return () => window.removeEventListener('bs-theme', h)
  }, [])

  useEffect(() => {
    if (!el.current || map.current) return
    const m = L.map(el.current, { zoomControl: false, preferCanvas: true, minZoom: 6, zoomSnap: 0.25, attributionControl: true, maxBounds: [[41.5, 11], [55.5, 28.5]], maxBoundsViscosity: 0.6 })
    m.attributionControl.setPrefix('<a href="https://leafletjs.com">Leaflet</a>').addAttribution(OSM)
    if (scale) L.control.scale({ imperial: false, position: 'bottomright' }).addTo(m)
    m.fitBounds(SK_BOUNDS, { paddingTopLeft: [6, initialPad.top], paddingBottomRight: [6, initialPad.bottom], animate: false })
    const pane = m.createPane('regions')
    pane.style.zIndex = '350'
    pane.style.pointerEvents = 'none'
    renderer.current = L.canvas({ padding: 0.3, tolerance: 8 })
    meLayer.current = L.layerGroup().addTo(m)
    const onZoom = () => {
      const z = m.getZoom()
      // dlaždice chcú celé stupne, prehľad Slovenska sa má naopak zmestiť presne
      m.options.zoomSnap = z >= TILE_ZOOM ? 1 : 0.25
      if (z >= TILE_ZOOM && z % 1) m.setZoom(Math.round(z), { animate: false })
      setZoom(m.getZoom())
    }
    m.on('zoomend', onZoom)
    onZoom()
    loadRegionsGeo()
      .then((geo) => {
        if (map.current !== m) return
        regionsLayer.current = L.geoJSON(geo, { pane: 'regions', interactive: false, style: { weight: 1, fill: true } }).addTo(m)
        setGeoReady((x) => x + 1)
      })
      .catch(() => {})
    map.current = m
    const ro = new ResizeObserver(() => m.invalidateSize())
    ro.observe(el.current)
    return () => {
      ro.disconnect()
      m.remove()
      map.current = null
      baseLayer.current = null
      layer.current = null
      regionsLayer.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const m = map.current
    if (!m) return
    baseLayer.current?.remove()
    baseLayer.current = makeBase(base).addTo(m)
  }, [base])

  // kraje: pri oddialení tvoria celú mapu, po priblížení ostane len jemná hranica
  const near = step >= TILE_ZOOM
  useEffect(() => {
    const rl = regionsLayer.current
    if (!rl) return
    const t = THEME[theme]
    const prog = regionFill ? regionProgress(data, new Set(visits.keys())) : null
    rl.setStyle((f) => {
      const id = Number((f?.properties as { id?: number })?.id)
      return near
        ? { color: t.line, weight: 1.4, opacity: 0.6, dashArray: '4 5', fillOpacity: 0 }
        : { color: t.border, weight: 1.2, opacity: 1, dashArray: undefined, fillColor: t.tint[prog ? printLevel(prog.get(id)?.pct ?? 0) : 1], fillOpacity: 1 }
    })
  }, [regionFill, visits, version, data, geoReady, near, theme])

  useEffect(() => {
    const ml = meLayer.current
    if (!ml) return
    ml.clearLayers()
    if (!me) return
    const c = theme === 'dark' ? '#ff8f86' : '#c12b25'
    L.circle([me.lat, me.lon], { radius: Math.max(me.acc, 30), color: c, weight: 1, fillOpacity: 0.12, interactive: false }).addTo(ml)
    L.circle([me.lat, me.lon], { radius: 500, color: c, weight: 1.5, dashArray: '3 5', fill: false, interactive: false }).addTo(ml)
    L.circleMarker([me.lat, me.lon], { radius: 8, color: '#fff', weight: 3, fillColor: c, fillOpacity: 1, interactive: false }).addTo(ml)
  }, [me, theme])

  // značky sa vytvoria raz pre daný výber miest…
  useEffect(() => {
    const m = map.current
    if (!m) return
    layer.current?.remove()
    const lg: L.LayerGroup = cluster
      ? new (MarkerClusterGroup as unknown as new (o: object) => L.LayerGroup)({
          disableClusteringAtZoom: 11,
          maxClusterRadius: 45,
          showCoverageOnHover: false,
          spiderfyOnMaxZoom: false,
          chunkedLoading: true,
          iconCreateFunction: (c: { getAllChildMarkers: () => L.Layer[] }) => {
            const ms = c.getAllChildMarkers()
            const done = ms.filter((x) => (x.options as MarkOpts).visited).length
            const size = ms.length < 10 ? 34 : ms.length < 50 ? 40 : 46
            return L.divIcon({ html: `<div style="--p:${Math.round((done / ms.length) * 100)}"><span>${ms.length}</span></div>`, className: 'bs-cluster', iconSize: [size, size] })
          },
        })
      : L.layerGroup()
    layer.current = lg
    markers.current.clear()
    const sorted = [...places].sort((a, b) => (a.tier === b.tier ? 0 : a.tier === 'main' ? 1 : -1))
    for (const p of sorted) {
      const mk = new IconMark([p.lat, p.lon], { renderer: renderer.current ?? undefined, cat: p.cat, radius: 3 })
      mk.on('click', () => onSelectRef.current(p.id))
      mk.bindTooltip(p.name, { direction: 'top', offset: [0, -8] })
      markers.current.set(p.id, mk)
    }
    const all = [...markers.current.values()]
    if (cluster) (lg as unknown as { addLayers: (l: L.Layer[]) => void }).addLayers(all)
    else all.forEach((mk) => lg.addLayer(mk))
    lg.addTo(m)
  }, [places, cluster])

  // …a potom sa už len prefarbujú
  useEffect(() => {
    const t = THEME[theme]
    const top: L.CircleMarker[] = []
    let sel: L.CircleMarker | null = null
    for (const p of places) {
      const mk = markers.current.get(p.id)
      if (!mk) continue
      const v = visits.get(p.id)
      const wish = !v && wishlist.has(p.id)
      const isSel = p.id === selectedId
      const r = radius(step, !!v, p.tier === 'main', isSel)
      const o: Partial<MarkOpts> = {
        visited: !!v,
        color: v ? t.halo : wish ? t.wish : t.line,
        weight: v || isSel ? Math.max(1, Math.min(2.5, r * 0.24)) : Math.max(1, Math.min(2, r * 0.4)),
        fillColor: v ? t.ind : t.off,
        fillOpacity: 1,
        opacity: 1,
        iconColor: v ? t.on : wish ? t.wish : t.icon,
      }
      mk.setStyle(o as L.PathOptions)
      mk.setRadius(r)
      mk.setTooltipContent(p.name + (v ? `, bol som tu${visitWhen(v) ? ` (${visitWhen(v)})` : ''}` : wish ? ', chcem navštíviť' : ''))
      if (isSel) sel = mk
      else if (v || wish) top.push(mk)
    }
    if (!cluster) {
      top.forEach((mk) => mk.bringToFront())
      ;(sel as L.CircleMarker | null)?.bringToFront()
    } else (layer.current as unknown as { refreshClusters?: () => void })?.refreshClusters?.()
  }, [places, visits, version, selectedId, cluster, wishlist, theme, step])

  useImperativeHandle(ref, () => {
    // stred posunutý tak, aby miesto ležalo vo voľnej časti mapy
    const go = (lat: number, lon: number, pad: Pad, z: number) => {
      const m = map.current
      if (!m) return
      const size = m.getSize()
      const target = L.point((size.x - (pad.right ?? 0)) / 2, pad.top + (size.y - pad.top - pad.bottom) / 2)
      const center = m.unproject(m.project([lat, lon], z).add(size.divideBy(2)).subtract(target), z)
      if (calm()) m.setView(center, z, { animate: false })
      else m.flyTo(center, z, { duration: 0.7 })
    }
    return {
      focus: (p, pad, z = 11) => go(p.lat, p.lon, pad, Math.max(Math.round(map.current?.getZoom() ?? z), z)),
      locate: (lat, lon, pad, z = 11) => go(lat, lon, pad, z),
      zoomBy: (d) => map.current?.setZoom(Math.round(map.current.getZoom()) + d),
      fitPlaces(ps, pad) {
        const m = map.current
        if (!m) return
        const b = ps.length ? L.latLngBounds(ps.map((p) => [p.lat, p.lon] as [number, number])) : SK_BOUNDS
        m.flyToBounds(ps.length > 200 ? SK_BOUNDS : b, { paddingTopLeft: [24, pad.top + 14], paddingBottomRight: [24 + (pad.right ?? 0), pad.bottom + 14], maxZoom: 12, duration: calm() ? 0 : 0.7 })
      },
    }
  })

  return <div ref={el} className="map" role="region" aria-label="Mapa miest na Slovensku" />
})
