import L from 'leaflet'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import type { AppData, Place } from '../lib/data'
import { CatDot } from './Icon'

type Group = 'both' | 'me' | 'them'
const COLORS: Record<Group, string> = { both: '#1b2c6b', me: '#7d9bea', them: '#e0634f' }

/** Porovnanie mojich návštev s iným používateľom (len hlavný zoznam). */
export function Compare({ data, mine, theirs, name }: { data: AppData; mine: Set<number>; theirs: Set<number>; name: string }) {
  const [show, setShow] = useState<Record<Group, boolean>>({ both: true, me: true, them: true })
  const [list, setList] = useState<Group>('them')
  const el = useRef<HTMLDivElement>(null)
  const map = useRef<L.Map | null>(null)
  const layer = useRef<L.LayerGroup | null>(null)

  const groups = useMemo(() => {
    const g: Record<Group, Place[]> = { both: [], me: [], them: [] }
    for (const p of data.places) {
      if (p.tier !== 'main') continue
      const a = mine.has(p.id)
      const b = theirs.has(p.id)
      if (a && b) g.both.push(p)
      else if (a) g.me.push(p)
      else if (b) g.them.push(p)
    }
    for (const k of Object.keys(g) as Group[]) g[k].sort((x, y) => x.name.localeCompare(y.name, 'sk'))
    return g
  }, [data, mine, theirs])

  const byRegion = useMemo(
    () =>
      data.regions.map((r) => {
        const all = data.places.filter((p) => p.tier === 'main' && p.region === r.id)
        return { r, me: all.filter((p) => mine.has(p.id)).length, them: all.filter((p) => theirs.has(p.id)).length, total: all.length }
      }),
    [data, mine, theirs],
  )

  useEffect(() => {
    if (!el.current || map.current) return
    const m = L.map(el.current, { minZoom: 6, scrollWheelZoom: false }).fitBounds([
      [47.73, 16.83],
      [49.62, 22.57],
    ])
    L.tileLayer('https://outdoor.tiles.freemap.sk/{z}/{x}/{y}', { maxZoom: 19, attribution: '&copy; Freemap Slovakia, OpenStreetMap' }).addTo(m)
    layer.current = L.layerGroup().addTo(m)
    map.current = m
    return () => {
      m.remove()
      map.current = null
    }
  }, [])

  useEffect(() => {
    const lg = layer.current
    if (!lg) return
    lg.clearLayers()
    const r = L.canvas({ padding: 0.3, tolerance: 6 })
    for (const g of ['them', 'me', 'both'] as Group[]) {
      if (!show[g]) continue
      for (const p of groups[g]) {
        L.circleMarker([p.lat, p.lon], { renderer: r, radius: 6, color: '#fff', weight: 1.5, fillColor: COLORS[g], fillOpacity: 1 })
          .bindTooltip(p.name, { direction: 'top', offset: [0, -5] })
          .addTo(lg)
      }
    }
  }, [groups, show])

  const label: Record<Group, string> = { both: 'Obaja', me: 'Len ty', them: `Len ${name}` }
  const tot = groups.both.length + groups.me.length + groups.them.length
  const overlap = tot ? Math.round((groups.both.length / tot) * 100) : 0

  return (
    <section className="card compare">
      <h2>Porovnanie so mnou</h2>
      <div className="cmp-stats">
        {(['both', 'me', 'them'] as Group[]).map((g) => (
          <button key={g} className={'cmp-stat' + (show[g] ? '' : ' off')} style={{ ['--c' as string]: g === 'both' ? 'var(--ind)' : COLORS[g] }} onClick={() => setShow({ ...show, [g]: !show[g] })} aria-pressed={show[g]}>
            <strong>{groups[g].length}</strong>
            <span>{label[g]}</span>
          </button>
        ))}
      </div>
      <p className="muted small">Spoločných máte {overlap} % zo všetkých miest, ktoré ste spolu navštívili. Ťuknutím na číslo skupinu na mape skryješ.</p>
      <div ref={el} className="cmp-map" />

      <h3>
        Podľa kraja <small className="muted">ty : {name}</small>
      </h3>
      <ul className="cmp-regions">
        {byRegion.map(({ r, me, them, total }) => (
          <li key={r.id}>
            <span className="cmp-rname">{r.name}</span>
            <span className={'cmp-n' + (me > them ? ' lead' : '')}>
              {me}
            </span>
            <span className="cmp-vs">:</span>
            <span className={'cmp-n' + (them > me ? ' lead' : '')}>
              {them}
            </span>
            <span className="muted small">/ {total}</span>
          </li>
        ))}
      </ul>

      <div className="seg" role="tablist">
        {(['them', 'me', 'both'] as Group[]).map((g) => (
          <button key={g} role="tab" aria-selected={list === g} className={list === g ? 'on' : ''} onClick={() => setList(g)}>
            {label[g]} ({groups[g].length})
          </button>
        ))}
      </div>
      <ul className="recent">
        {groups[list].slice(0, 150).map((p) => (
          <li key={p.id}>
            <CatDot cat={p.cat} size={38} on={list !== 'them'} />
            <Link to={`/miesto/${p.slug}`}>{p.name}</Link>
            <span className="muted small">{data.regionById.get(p.region)?.name}</span>
          </li>
        ))}
        {!groups[list].length && <li className="muted">Zatiaľ žiadne miesto.</li>}
      </ul>
    </section>
  )
}
