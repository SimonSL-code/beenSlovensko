import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { MapView, type MapHandle } from '../components/MapView'
import { PlaceDetail } from '../components/PlaceDetail'
import { norm, pct } from '../lib/data'
import { useStore } from '../lib/store'
import './home.css'

type Filters = { cats: string[]; region: number | 0; bonus: boolean; show: 'all' | 'todo' | 'done'; q: string }
const LS_F = 'bs-filters-v1'
const defaultFilters: Filters = { cats: [], region: 0, bonus: false, show: 'all', q: '' }

function loadFilters(): Filters {
  try {
    return { ...defaultFilters, ...JSON.parse(localStorage.getItem(LS_F) || '{}'), q: '' }
  } catch {
    return defaultFilters
  }
}

export function Home() {
  const { data, visits, version, toggleVisit } = useStore()
  const [f, setF] = useState<Filters>(loadFilters)
  const { slug } = useParams()
  const nav = useNavigate()
  const mapRef = useRef<MapHandle>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const selected = slug && data ? data.bySlug.get(slug) ?? null : null

  useEffect(() => {
    listRef.current?.scrollTo({ top: 0 })
    if (selected) mapRef.current?.focus(selected, 11)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected?.id])

  useEffect(() => {
    const { q: _q, ...rest } = f
    void _q
    localStorage.setItem(LS_F, JSON.stringify(rest))
  }, [f])

  const filtered = useMemo(() => {
    if (!data) return []
    const q = norm(f.q.trim())
    return data.places.filter(
      (p) =>
        (f.bonus || p.tier === 'main') &&
        (!f.cats.length || f.cats.includes(p.cat)) &&
        (!f.region || p.region === f.region) &&
        (f.show === 'all' || (f.show === 'done') === visits.has(p.id)) &&
        (!q || norm(p.name).includes(q) || norm(p.obec ?? '').includes(q)),
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, f, visits, version])

  const mapPlaces = useMemo(() => (selected && !filtered.includes(selected) ? [...filtered, selected] : filtered), [filtered, selected])

  const sortedList = useMemo(
    () => [...filtered].sort((a, b) => (a.tier === b.tier ? a.name.localeCompare(b.name, 'sk') : a.tier === 'main' ? -1 : 1)),
    [filtered],
  )

  if (!data) return null
  const mainInView = filtered.filter((p) => p.tier === 'main')
  const doneInView = mainInView.filter((p) => visits.has(p.id)).length

  const select = (id: number) => {
    const p = data.byId.get(id)
    if (p) nav(`/miesto/${p.slug}`)
  }
  const toggleCat = (id: string) => setF((s) => ({ ...s, cats: s.cats.includes(id) ? s.cats.filter((c) => c !== id) : [...s.cats, id] }))

  return (
    <div className="home">
      <div className="home-map">
        <MapView ref={mapRef} data={data} places={mapPlaces} visits={visits} version={version} selectedId={selected?.id ?? null} onSelect={select} />
        <div className="map-seg" role="radiogroup" aria-label="Zobraziť na mape">
          {(
            [
              ['all', 'Všetky'],
              ['done', 'Bol som'],
              ['todo', 'Nebol som'],
            ] as const
          ).map(([v, label]) => (
            <button key={v} role="radio" aria-checked={f.show === v} className={f.show === v ? 'on' : ''} onClick={() => setF({ ...f, show: v })}>
              {label}
            </button>
          ))}
        </div>
      </div>
      <aside className="home-side" ref={listRef}>
        {selected ? (
          <PlaceDetail place={selected} onClose={() => nav('/')} onFocus={() => mapRef.current?.focus(selected)} />
        ) : (
          <>
            <div className="filters">
              <input
                className="search"
                type="search"
                placeholder="Hľadaj hrad, jaskyňu, obec…"
                value={f.q}
                onChange={(e) => setF({ ...f, q: e.target.value })}
                aria-label="Hľadať"
              />
              <div className="cat-chips" role="group" aria-label="Kategórie">
                {data.categories.map((c) => (
                  <button
                    key={c.id}
                    className={'cat-chip' + (f.cats.includes(c.id) ? ' on' : '')}
                    style={{ ['--c' as string]: c.color }}
                    onClick={() => toggleCat(c.id)}
                    aria-pressed={f.cats.includes(c.id)}
                  >
                    <span aria-hidden>{c.icon}</span> {c.name}
                  </button>
                ))}
                {f.cats.length > 0 && (
                  <button className="cat-chip clear" onClick={() => setF({ ...f, cats: [] })}>
                    Všetky
                  </button>
                )}
              </div>
              <div className="filter-row">
                <select value={f.region} onChange={(e) => setF({ ...f, region: Number(e.target.value) })} aria-label="Kraj">
                  <option value={0}>Celé Slovensko</option>
                  {data.regions.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
                <select value={f.show} onChange={(e) => setF({ ...f, show: e.target.value as Filters['show'] })} aria-label="Zobraziť">
                  <option value="all">Všetky</option>
                  <option value="todo">Nenavštívené</option>
                  <option value="done">Navštívené</option>
                </select>
                <label className="switch">
                  <input type="checkbox" checked={f.bonus} onChange={(e) => setF({ ...f, bonus: e.target.checked })} />
                  <span>Bonus</span>
                </label>
              </div>
              <div className="summary">
                <span>
                  <strong>{doneInView}</strong> / {mainInView.length} navštívených ({pct(doneInView, mainInView.length)} %)
                </span>
                <button className="link-btn" onClick={() => mapRef.current?.fitPlaces(filtered)}>
                  priblížiť výber
                </button>
              </div>
            </div>
            <ul className="place-list">
              {sortedList.slice(0, 400).map((p) => {
                const c = data.catById.get(p.cat)
                const v = visits.has(p.id)
                return (
                  <li key={p.id} className={v ? 'visited' : ''}>
                    <button
                      className={'check' + (v ? ' on' : '')}
                      style={{ ['--c' as string]: c?.color }}
                      onClick={() => toggleVisit(p.id)}
                      aria-label={(v ? 'Zrušiť návštevu: ' : 'Označiť ako navštívené: ') + p.name}
                      aria-pressed={v}
                    >
                      {v ? '✓' : ''}
                    </button>
                    <button className="place-row" onClick={() => select(p.id)}>
                      <span className="place-name">
                        {p.name}
                        {p.unesco && <span className="mini-unesco">UNESCO</span>}
                        {p.tier === 'bonus' && <span className="mini-bonus">bonus</span>}
                      </span>
                      <span className="place-meta">
                        {c?.icon} {c?.name} · {p.obec ?? data.regionById.get(p.region)?.name}
                      </span>
                    </button>
                  </li>
                )
              })}
              {sortedList.length === 0 && <li className="empty">Nič sa nenašlo. Skús zmeniť filtre.</li>}
              {sortedList.length > 400 && <li className="empty">Zobrazených 400 z {sortedList.length}. Spresni filter.</li>}
            </ul>
          </>
        )}
      </aside>
    </div>
  )
}
