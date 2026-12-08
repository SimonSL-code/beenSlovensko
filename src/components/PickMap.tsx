import L from 'leaflet'
import { useEffect, useRef } from 'react'

/** Malá mapa na výber bodu kliknutím. */
export function PickMap({ value, onChange, center }: { value: [number, number] | null; onChange: (v: [number, number]) => void; center?: [number, number] }) {
  const el = useRef<HTMLDivElement>(null)
  const map = useRef<L.Map | null>(null)
  const mk = useRef<L.CircleMarker | null>(null)
  const cb = useRef(onChange)
  cb.current = onChange
  useEffect(() => {
    if (!el.current || map.current) return
    const m = L.map(el.current, { minZoom: 6 })
    if (center) {
      m.setView(center, 15)
      L.circleMarker(center, { radius: 8, color: '#6b716c', weight: 2, dashArray: '3 3', fillOpacity: 0.15, interactive: false })
        .bindTooltip('pôvodná poloha', { permanent: false })
        .addTo(m)
    }
    else
      m.fitBounds([
        [47.73, 16.83],
        [49.62, 22.57],
      ])
    L.tileLayer('https://outdoor.tiles.freemap.sk/{z}/{x}/{y}', { maxZoom: 19, attribution: '&copy; Freemap Slovakia, OpenStreetMap' }).addTo(m)
    m.on('click', (e: L.LeafletMouseEvent) => cb.current([+e.latlng.lat.toFixed(6), +e.latlng.lng.toFixed(6)]))
    map.current = m
    return () => {
      m.remove()
      map.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => {
    const m = map.current
    if (!m || !value) return
    if (!mk.current) mk.current = L.circleMarker(value, { radius: 9, color: '#fff', weight: 3, fillColor: '#c2255c', fillOpacity: 1 }).addTo(m)
    else mk.current.setLatLng(value)
    if (!m.getBounds().contains(value) || m.getZoom() < 10) m.setView(value, Math.max(m.getZoom(), 13))
  }, [value])
  return <div ref={el} className="pick-map" />
}
