import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'
import { loadRegionsGeo, type AppData, type Place } from '../lib/data'
import type { Visits } from '../lib/store'

export type MapHandle = { focus: (p: Place, zoom?: number) => void; fitPlaces: (ps: Place[]) => void }

type Props = {
  data: AppData
  places: Place[]
  visits: Visits
  version: number
  selectedId: number | null
  onSelect: (id: number) => void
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

export const MapView = forwardRef<MapHandle, Props>(function MapView({ data, places, visits, version, selectedId, onSelect }, ref) {
  const el = useRef<HTMLDivElement>(null)
  const map = useRef<L.Map | null>(null)
  const layer = useRef<L.LayerGroup | null>(null)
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
    loadRegionsGeo()
      .then((geo) => {
        L.geoJSON(geo, {
          pane: 'regions',
          interactive: false,
          style: { color: '#1f4d3a', weight: 1.2, opacity: 0.55, fill: false, dashArray: '4 4' },
        }).addTo(m)
      })
      .catch(() => {})
    // jedno trvalé plátno pre všetky kolieska
    renderer.current = L.canvas({ padding: 0.3, tolerance: 8 })
    layer.current = L.layerGroup().addTo(m)
    map.current = m
    const ro = new ResizeObserver(() => m.invalidateSize())
    ro.observe(el.current!)
    return () => {
      ro.disconnect()
      m.remove()
      map.current = null
    }
  }, [])

  useEffect(() => {
    const lg = layer.current
    if (!lg) return
    lg.clearLayers()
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
        fillColor: visited ? color : '#ffffff',
        fillOpacity: visited ? 1 : 0.92,
        opacity: p.tier === 'main' ? 1 : 0.85,
      })
      mk.bindTooltip(`${data.catById.get(p.cat)?.icon ?? ''} ${p.name}${visited ? ' ✓' : ''}`, { direction: 'top', offset: [0, -6] })
      mk.on('click', () => onSelectRef.current(p.id))
      mk.addTo(lg)
      markers.current.set(p.id, mk)
    }
  }, [places, visits, version, selectedId, data])

  useImperativeHandle(ref, () => ({
    focus(p, zoom = 13) {
      const m = map.current
      if (!m) return
      m.flyTo([p.lat, p.lon], Math.max(m.getZoom(), zoom), { duration: 0.6 })
    },
    fitPlaces(ps) {
      const m = map.current
      if (!m || !ps.length) return
      m.fitBounds(L.latLngBounds(ps.map((p) => [p.lat, p.lon] as [number, number])), { padding: [30, 30], maxZoom: 12 })
    },
  }))

  return <div ref={el} className="map" role="region" aria-label="Mapa zaujímavostí" />
})
