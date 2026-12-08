import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { MarkerClusterGroup } from 'leaflet.markercluster'
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { loadRegionsGeo, type AppData, type Place } from '../lib/data'
import { progressColor, regionProgress } from '../lib/geo'
import type { Visits } from '../lib/store'

export type MapHandle = { focus: (p: Place, zoom?: number) => void; fitPlaces: (ps: Place[]) => void; locate: (lat: number, lon: number, zoom?: number) => void }

type Props = {
  data: AppData
  places: Place[]
  visits: Visits
  version: number
  selectedId: number | null
  onSelect: (id: number) => void
  regionFill?: boolean
  cluster?: boolean
  me?: { lat: number; lon: number; acc: number } | null
  wishlist?: Set<number>
}

const LS_BASE = 'bs-base'
const retina = typeof devicePixelRatio !== 'undefined' && devicePixelRatio > 1
const FREEMAP = '&copy; <a href="https://www.freemap.sk">Freemap Slovakia</a>'
const OSM = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'

function makeBases(): Record<string, L.TileLayer> {
  return {
    'Turistická mapa': L.tileLayer(`https://outdoor.tiles.freemap.sk/{z}/{x}/{y}${retina ? '@2x' : ''}`, { maxZoom: 19, attribution: `${FREEMAP}, ${OSM}` }),
    Ortofoto: L.tileLayer('https://ofmozaika.tiles.freemap.sk/{z}/{x}/{y}.jpg', { maxZoom: 20, maxNativeZoom: 19, attribution: `Ortofoto &copy; GKÚ, NLC (CC BY 4.0), ${FREEMAP}` }),
    OpenStreetMap: L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: OSM }),
  }
}

const SK_BOUNDS = L.latLngBounds([47.73, 16.83], [49.62, 22.57])

export const MapView = forwardRef<MapHandle, Props>(function MapView({ data, places, visits, version, selectedId, onSelect, regionFill = false, cluster = false, me = null, wishlist }, ref) {
  const el = useRef<HTMLDivElement>(null)
  const map = useRef<L.Map | null>(null)
  const layer = useRef<L.LayerGroup | null>(null)
  const regionsLayer = useRef<L.GeoJSON | null>(null)
  const meLayer = useRef<L.LayerGroup | null>(null)
  const [geoReady, setGeoReady] = useState(0)
  const renderer = useRef<L.Canvas | null>(null)
  const markers = useRef(new Map<number, L.CircleMarker>())
  const onSelectRef = useRef(onSelect)
  onSelectRef.current = onSelect

  useEffect(() => {
    if (!el.current || map.current) return
    const m = L.map(el.current, { zoomControl: true, preferCanvas: true, minZoom: 6 })
    m.fitBounds(SK_BOUNDS, { padding: [8, 8] })
    const bases = makeBases()
    const saved = localStorage.getItem(LS_BASE)
    ;(bases[saved ?? ''] ?? bases['Turistická mapa']).addTo(m)
    L.control.layers(bases, undefined, { position: 'topright' }).addTo(m)
    m.on('baselayerchange', (e: L.LayersControlEvent) => localStorage.setItem(LS_BASE, e.name))
    L.control.scale({ imperial: false }).addTo(m)
    // hranice krajov: vlastná vrstva pod kolieskami, bez zachytávania kliknutí
    const rp = m.createPane('regions')
    rp.style.zIndex = '350'
    rp.style.pointerEvents = 'none'
    // pri priblížení kraje zosvetli, aby neprekrývali mapu
    const fade = () => (rp.style.opacity = m.getZoom() >= 10 ? '0.35' : m.getZoom() >= 9 ? '0.6' : '1')
    m.on('zoomend', fade)
    fade()
    loadRegionsGeo()
      .then((geo) => {
        regionsLayer.current = L.geoJSON(geo, {
          pane: 'regions',
          interactive: false,
          style: { color: '#1f4d3a', weight: 1.2, opacity: 0.55, fill: false, dashArray: '4 4' },
        }).addTo(m)
        setGeoReady((x) => x + 1)
      })
      .catch(() => {})
    // jedno trvalé plátno pre všetky kolieska
    renderer.current = L.canvas({ padding: 0.3, tolerance: 8 })
    meLayer.current = L.layerGroup().addTo(m)
    map.current = m
    const ro = new ResizeObserver(() => m.invalidateSize())
    ro.observe(el.current!)
    return () => {
      ro.disconnect()
      m.remove()
      map.current = null
    }
  }, [])

  // kraje vyfarbené podľa pokroku
  useEffect(() => {
    const rl = regionsLayer.current
    if (!rl) return
    const prog = regionFill ? regionProgress(data, new Set(visits.keys())) : null
    rl.setStyle((f) => {
      const id = Number((f?.properties as { id?: number })?.id)
      return prog
        ? { color: '#fffdf8', weight: 2, opacity: 1, dashArray: undefined, fill: true, fillColor: progressColor(prog.get(id)?.pct ?? 0), fillOpacity: 0.55 }
        : { color: '#1f4d3a', weight: 1.2, opacity: 0.55, dashArray: '4 4', fill: false }
    })
  }, [regionFill, visits, version, data, geoReady])

  // moja poloha
  useEffect(() => {
    const ml = meLayer.current
    if (!ml) return
    ml.clearLayers()
    if (!me) return
    L.circle([me.lat, me.lon], { radius: Math.max(me.acc, 30), color: '#2a6fdb', weight: 1, fillOpacity: 0.12, interactive: false }).addTo(ml)
    L.circle([me.lat, me.lon], { radius: 500, color: '#2a6fdb', weight: 1, dashArray: '3 5', fill: false, interactive: false }).addTo(ml)
    L.circleMarker([me.lat, me.lon], { radius: 7, color: '#fff', weight: 3, fillColor: '#2a6fdb', fillOpacity: 1, interactive: false }).addTo(ml)
  }, [me])

  useEffect(() => {
    const m = map.current
    if (!m) return
    if (layer.current) m.removeLayer(layer.current)
    const lg: L.LayerGroup = cluster
      ? (new (MarkerClusterGroup as unknown as new (o: object) => L.LayerGroup)({
          disableClusteringAtZoom: 11,
          maxClusterRadius: 45,
          showCoverageOnHover: false,
          spiderfyOnMaxZoom: false,
          chunkedLoading: true,
          iconCreateFunction: (c: { getAllChildMarkers: () => L.Layer[] }) => {
            const ms = c.getAllChildMarkers() as L.CircleMarker[]
            const done = ms.filter((x) => (x.options as { visited?: boolean }).visited).length
            const n = ms.length
            const size = n < 10 ? 30 : n < 50 ? 36 : 42
            return L.divIcon({
              html: `<div style="--p:${Math.round((done / n) * 100)}"><span>${n}</span></div>`,
              className: 'bs-cluster',
              iconSize: [size, size],
            })
          },
        }))
      : L.layerGroup()
    lg.addTo(m)
    layer.current = lg
    markers.current.clear()
    const sorted = [...places].sort((a, b) => Number(visits.has(a.id)) - Number(visits.has(b.id)) || (a.tier === 'main' ? 1 : -1))
    for (const p of sorted) {
      const color = data.catById.get(p.cat)?.color ?? '#333'
      const visited = visits.has(p.id)
      const sel = p.id === selectedId
      const mk = L.circleMarker([p.lat, p.lon], {
        renderer: renderer.current ?? undefined,
        radius: (p.tier === 'main' ? 7 : 4.5) + (sel ? 4 : 0),
        color: visited ? '#ffffff' : color,
        weight: visited ? 2 : 2.5,
        fillColor: visited ? color : wishlist?.has(p.id) ? '#ffc9d6' : '#ffffff',
        fillOpacity: visited ? 1 : 0.92,
        opacity: p.tier === 'main' ? 1 : 0.85,
        visited,
      } as L.CircleMarkerOptions)
      mk.bindTooltip(`${data.catById.get(p.cat)?.icon ?? ''} ${p.name}${visited ? (visits.get(p.id)?.verified ? ' ✓📍' : ' ✓') : wishlist?.has(p.id) ? ' ♥' : ''}`, { direction: 'top', offset: [0, -6] })
      mk.on('click', () => onSelectRef.current(p.id))
      mk.addTo(lg)
      markers.current.set(p.id, mk)
    }
  }, [places, visits, version, selectedId, data, cluster, wishlist])

  useImperativeHandle(ref, () => ({
    focus(p, zoom = 13) {
      const m = map.current
      if (!m) return
      m.flyTo([p.lat, p.lon], Math.max(m.getZoom(), zoom), { duration: 0.6 })
    },
    locate(lat, lon, zoom = 12) {
      map.current?.flyTo([lat, lon], zoom, { duration: 0.6 })
    },
    fitPlaces(ps) {
      const m = map.current
      if (!m || !ps.length) return
      m.fitBounds(L.latLngBounds(ps.map((p) => [p.lat, p.lon] as [number, number])), { padding: [30, 30], maxZoom: 12 })
    },
  }))

  return <div ref={el} className="map" role="region" aria-label="Mapa zaujímavostí" />
})
