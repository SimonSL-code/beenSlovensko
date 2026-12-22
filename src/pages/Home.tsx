import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { FiltersDialog, LayersDialog, type Filters, type MapOpts, type Show, type Sort } from '../components/Filters'
import { CatDot, CatIcon, Icon } from '../components/Icon'
import { InstallHint } from '../components/InstallHint'
import { BASES, MapView, type MapHandle, type Pad } from '../components/MapView'
import { PlaceDetail } from '../components/PlaceDetail'
import { Sheet } from '../components/Sheet'
import { norm, pct, type Place } from '../lib/data'
import { CHECKIN_RADIUS_KM, distanceKm, fmtKm, getPosition } from '../lib/geo'
import { useDesktop } from '../lib/hooks'
import { catOne } from '../lib/labels'
import { useStore } from '../lib/store'
import './home.css'

type Me = { lat: number; lon: number; acc: number }
const LS_MAP = 'bs-map-opts'
const LS_F = 'bs-filters-v1'
const defaultFilters: Filters = { cats: [], region: 0, bonus: false, show: 'all', q: '', sort: 'known' }

function loadMapOpts(): MapOpts {
  try {
    // „Kraje“ bývali predvolene vypnuté; v novej mape tvoria základ, preto vlastný kľúč
    const o = JSON.parse(localStorage.getItem(LS_MAP) || '{}') as { regionTint?: boolean; cluster?: boolean }
    const base = BASES.find((b) => b === localStorage.getItem('bs-base')) ?? BASES[0]
    return { regions: o.regionTint ?? true, cluster: !!o.cluster, base }
  } catch {
    return { regions: true, cluster: false, base: BASES[0] }
  }
}
function loadFilters(): Filters {
  try {
    const f = { ...defaultFilters, ...JSON.parse(localStorage.getItem(LS_F) || '{}'), q: '' } as Filters
    return { ...f, sort: f.sort === 'near' ? 'known' : f.sort }
  } catch {
    return defaultFilters
  }
}

const SHOW: [Show, string][] = [
  ['all', 'Všetky'],
  ['done', 'Bol som'],
  ['todo', 'Nebol som'],
  ['wish', 'Chcem'],
]
// na nízkom displeji (telefón naležato) stačí polovica výšky
const listSnaps = (h: number) => [104, h < 440 ? Math.round(h * 0.5) : Math.max(300, Math.round(h * 0.47)), h - 78]
const detailSnaps = (h: number) => [Math.round(h * 0.44), Math.round(h * 0.79), h - 8]

export function Home() {
  const { data, visits, version, toggleVisit, wishlist, checkIn, toast } = useStore()
  const desktop = useDesktop()
  const { slug } = useParams()
  const nav = useNavigate()
  const [f, setF] = useState<Filters>(loadFilters)
  const [opts, setOpts] = useState(loadMapOpts)
  const [me, setMe] = useState<Me | null>(null)
  const [locating, setLocating] = useState(false)
  const [snap, setSnap] = useState(1)
  const [dSnap, setDSnap] = useState(1)
  const [dialog, setDialog] = useState<'filters' | 'layers' | null>(null)
  const mapRef = useRef<MapHandle>(null)
  const box = useRef<HTMLDivElement>(null)
  const selected = slug && data ? data.bySlug.get(slug) ?? null : null
  const lastSelected = useRef<Place | null>(null)
  if (selected) lastSelected.current = selected

  /** Koľko mapy zakrývajú panely. */
  const pad = useCallback(
    (detail: boolean): Pad => {
      if (desktop) return { top: 70, bottom: 20, right: detail ? 430 : 0 }
      const h = box.current?.clientHeight ?? window.innerHeight - 64
      return detail ? { top: 0, bottom: detailSnaps(h)[1] } : { top: 128, bottom: Math.min(listSnaps(h)[snap], listSnaps(h)[1]) }
    },
    [desktop, snap],
  )

  useEffect(() => localStorage.setItem(LS_MAP, JSON.stringify({ regionTint: opts.regions, cluster: opts.cluster })), [opts])
  useEffect(() => localStorage.setItem('bs-base', opts.base), [opts.base])
  useEffect(() => {
    const { q: _q, ...rest } = f
    void _q
    localStorage.setItem(LS_F, JSON.stringify(rest))
  }, [f])

  useEffect(() => {
    if (!selected) return
    setDSnap(1)
    mapRef.current?.focus(selected, pad(true))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected?.id])

  const locate = async () => {
    setLocating(true)
    try {
      const pos = await getPosition()
      const m = { lat: pos.coords.latitude, lon: pos.coords.longitude, acc: pos.coords.accuracy }
      setMe(m)
      setF((s) => ({ ...s, sort: 'near' }))
      if (selected) nav('/')
      if (snap === 2) setSnap(1)
      mapRef.current?.locate(m.lat, m.lon, pad(false))
    } catch (e) {
      toast((e as GeolocationPositionError)?.code === 1 ? 'Povoľ prístup k polohe v prehliadači' : 'Polohu sa nepodarilo zistiť')
    } finally {
      setLocating(false)
    }
  }

  const q = norm(f.q.trim())
  const filtered = useMemo(() => {
    if (!data) return []
    return data.places.filter(
      (p) =>
        (f.bonus || p.tier === 'main' || (!!q && norm(p.name).includes(q))) &&
        (!f.cats.length || f.cats.includes(p.cat)) &&
        (!f.region || p.region === f.region) &&
        (f.show === 'all' || (f.show === 'wish' ? wishlist.has(p.id) && !visits.has(p.id) : (f.show === 'done') === visits.has(p.id))) &&
        (!q || norm(p.name).includes(q) || norm(p.obec ?? '').includes(q)),
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, f.bonus, f.cats, f.region, f.show, q, visits, version, wishlist])
  // značky sa nemajú tvoriť nanovo, keď sa výber miest nezmenil (napr. po odškrtnutí)
  const prevPlaces = useRef<Place[]>([])
  const mapPlaces = useMemo(() => {
    const next = selected && !filtered.includes(selected) ? [...filtered, selected] : filtered
    const p = prevPlaces.current
    if (p.length === next.length && p.every((x, i) => x === next[i])) return p
    return (prevPlaces.current = next)
  }, [filtered, selected])

  const near = f.sort === 'near' && !!me
  const dist = useMemo(() => {
    const m = new Map<number, number>()
    if (me) for (const p of filtered) m.set(p.id, distanceKm(me.lat, me.lon, p.lat, p.lon))
    return m
  }, [filtered, me])
  const list = useMemo(() => {
    if (near) return [...filtered].sort((a, b) => dist.get(a.id)! - dist.get(b.id)!).slice(0, 80)
    // dáta prichádzajú zoradené podľa známosti, hlavné miesta majú prednosť pred bonusovými
    const main = filtered.filter((p) => p.tier === 'main')
    const bonus = filtered.filter((p) => p.tier === 'bonus')
    if (f.sort === 'name') for (const l of [main, bonus]) l.sort((a, b) => a.name.localeCompare(b.name, 'sk'))
    return [...main, ...bonus]
  }, [filtered, near, dist, f.sort])

  const select = useCallback((p: Place) => nav(`/miesto/${p.slug}`), [nav])
  const selectId = useCallback((id: number) => data?.byId.get(id) && select(data.byId.get(id)!), [data, select])
  const tick = useCallback((p: Place) => void toggleVisit(p.id, true), [toggleVisit])
  const check = useCallback((p: Place) => void checkIn(p.id), [checkIn])
  if (!data) return null

  const mainScope = data.places.filter((p) => p.tier === 'main' && (!f.cats.length || f.cats.includes(p.cat)) && (!f.region || p.region === f.region))
  const done = mainScope.filter((p) => visits.has(p.id)).length
  const active = f.cats.length + (f.region ? 1 : 0) + (f.bonus ? 1 : 0)
  const apply = (next: Filters) => {
    setF(next)
    if (next.cats !== f.cats || next.region !== f.region) {
      const ps = data.places.filter((p) => (next.bonus || p.tier === 'main') && (!next.cats.length || next.cats.includes(p.cat)) && (!next.region || p.region === next.region))
      mapRef.current?.fitPlaces(ps, pad(false))
    }
  }
  const toggleCat = (id: string) => apply({ ...f, cats: f.cats.includes(id) ? f.cats.filter((c) => c !== id) : [...f.cats, id] })

  const search = (
    <div className="searchbar">
      <Icon name="search" size={20} />
      <input
        type="search"
        placeholder="Hrad, jaskyňa, obec…"
        aria-label="Hľadať miesto"
        value={f.q}
        onFocus={() => setSnap(2)}
        onChange={(e) => setF({ ...f, q: e.target.value })}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      />
      {f.q && (
        <button className="icon-btn" onClick={() => setF({ ...f, q: '' })} aria-label="Vymazať hľadanie">
          <Icon name="close" size={18} />
        </button>
      )}
      <button className="icon-btn filter-btn" onClick={() => setDialog('filters')} aria-label={active ? `Filtre, zapnuté: ${active}` : 'Filtre'}>
        <Icon name="filter" size={20} />
        {active > 0 && <b aria-hidden>{active}</b>}
      </button>
    </div>
  )
  const listHead = (
    <>
      <div className="list-head">
        <h1>
          {done} z {mainScope.length} miest
        </h1>
        <select
          value={f.sort}
          aria-label="Zoradiť"
          onChange={(e) => {
            const sort = e.target.value as Sort
            if (sort === 'near' && !me) void locate()
            else setF({ ...f, sort })
          }}
        >
          <option value="known">Najznámejšie</option>
          <option value="name">Podľa abecedy</option>
          <option value="near">Najbližšie</option>
        </select>
      </div>
      <div className="beads" style={{ ['--p' as string]: `${pct(done, mainScope.length)}%` }} role="progressbar" aria-label="Navštívené" aria-valuemin={0} aria-valuemax={mainScope.length} aria-valuenow={done}>
        <i />
      </div>
      <div className="seg" role="radiogroup" aria-label="Ktoré miesta ukázať">
        {SHOW.map(([v, label]) => (
          <button key={v} role="radio" aria-checked={f.show === v} className={f.show === v ? 'on' : ''} onClick={() => setF({ ...f, show: v })}>
            {label}
          </button>
        ))}
      </div>
      {near && (
        <div className="near">
          <span>Podľa vzdialenosti od teba{me!.acc > 200 ? `, presnosť asi ${fmtKm(me!.acc / 1000)}` : ''}</span>
          <button className="link-btn" onClick={locate}>
            Obnoviť
          </button>
        </div>
      )}
    </>
  )
  const listBody = (
    <>
      {visits.size >= 3 && <div style={{ padding: '4px 16px 0' }}><InstallHint /></div>}
      <ul className="place-list">
        {list.slice(0, 400).map((p) => (
          <PlaceRow
            key={p.id}
            p={p}
            region={data.regionById.get(p.region)?.name}
            on={visits.has(p.id)}
            wish={wishlist.has(p.id)}
            sel={p.id === selected?.id}
            km={near ? dist.get(p.id) : undefined}
            canCheck={near && (dist.get(p.id) ?? 9) <= CHECKIN_RADIUS_KM && !visits.get(p.id)?.verified}
            onOpen={select}
            onTick={tick}
            onCheck={check}
          />
        ))}
      </ul>
      {!list.length && <Empty f={f} reset={() => apply({ ...defaultFilters, sort: f.sort })} />}
      {list.length > 400 && <p className="muted small" style={{ padding: '0 16px' }}>Zobrazených je prvých 400 z {list.length}. Zúž výber filtrom alebo hľadaním.</p>}
      <div className="list-foot">
        <Link to="/navrh">Navrhnúť chýbajúce miesto</Link>
        <Link to="/sukromie">Súkromie</Link>
      </div>
    </>
  )

  const shareLink = async () => {
    const url = `${location.origin}/miesto/${selected!.slug}`
    try {
      if (navigator.share) await navigator.share({ title: selected!.name, url })
      else {
        await navigator.clipboard.writeText(url)
        toast('Odkaz je skopírovaný')
      }
    } catch {
      /* zrušené */
    }
  }

  return (
    <div className="home" ref={box}>
      {desktop && (
        <aside className="side" aria-label="Zoznam miest">
          <div className="side-head">
            {search}
            {listHead}
          </div>
          <div className="side-list">{listBody}</div>
        </aside>
      )}
      <div className="home-map">
        <MapView
          ref={mapRef}
          data={data}
          places={mapPlaces}
          visits={visits}
          version={version}
          selectedId={selected?.id ?? null}
          onSelect={selectId}
          base={opts.base}
          regionFill={opts.regions}
          cluster={opts.cluster}
          me={me}
          wishlist={wishlist}
          initialPad={desktop ? { top: 70, bottom: 20 } : { top: 128, bottom: Math.round((window.innerHeight - 64) * 0.47) }}
          scale={desktop}
        />
        <div className={'map-top' + (selected && !desktop ? ' away' : '')}>
          {!desktop && search}
          {(desktop || snap < 2) && (
            <div className="chips" role="group" aria-label="Kategórie">
              {data.categories.map((c) => (
                <button key={c.id} className={'chip-btn' + (f.cats.includes(c.id) ? ' on' : '')} aria-pressed={f.cats.includes(c.id)} onClick={() => toggleCat(c.id)}>
                  <CatIcon cat={c.id} size={20} />
                  {c.name}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className={'map-fabs' + (!desktop && (selected || snap === 2) ? ' away' : '')}>
          {desktop && (
            <>
              <button className="chip-btn round" onClick={() => mapRef.current?.zoomBy(1)} aria-label="Priblížiť">
                <Icon name="plus" size={20} width={2.4} />
              </button>
              <button className="chip-btn round" onClick={() => mapRef.current?.zoomBy(-1)} aria-label="Oddialiť">
                <Icon name="minus" size={20} width={2.4} />
              </button>
            </>
          )}
          <button className="chip-btn round" onClick={() => setDialog('layers')} aria-label="Nastavenia mapy">
            <Icon name="layers" size={20} />
          </button>
          <button className="chip-btn near-btn" onClick={locate} disabled={locating} aria-label="Miesta v okolí">
            <Icon name="locate" size={20} />
            <span>{locating ? 'Hľadám…' : 'V okolí'}</span>
          </button>
        </div>
        {desktop && selected && (
          <aside className="detail-card" key={selected.id}>
            <button className="icon-btn detail-close" onClick={() => nav('/')} aria-label="Zavrieť detail">
              <Icon name="close" />
            </button>
            <PlaceDetail place={selected} />
          </aside>
        )}
      </div>
      {!desktop && (
        <>
          <Sheet label="Zoznam miest" snaps={listSnaps} snap={snap} onSnap={setSnap} head={listHead} hidden={!!selected} resetKey={`${f.show}${f.sort}${f.cats}${f.region}${q}`}>
            {listBody}
          </Sheet>
          <Sheet label="Detail miesta" className="detail-sheet" snaps={detailSnaps} snap={dSnap} onSnap={setDSnap} onDismiss={() => nav('/')} hidden={!selected} resetKey={selected?.id}>
            {lastSelected.current && <PlaceDetail place={lastSelected.current} />}
          </Sheet>
          {selected && dSnap < 2 && (
            <div className="detail-nav">
              <button className="icon-btn" onClick={() => nav('/')} aria-label="Späť na mapu">
                <Icon name="back" />
              </button>
              <button className="icon-btn" onClick={shareLink} aria-label="Zdieľať miesto">
                <Icon name="share" size={21} />
              </button>
            </div>
          )}
        </>
      )}
      {dialog === 'filters' && <FiltersDialog data={data} f={f} setF={apply} count={filtered.length} onClose={() => setDialog(null)} />}
      {dialog === 'layers' && <LayersDialog o={opts} setO={setOpts} onClose={() => setDialog(null)} />}
    </div>
  )
}

type RowProps = {
  p: Place
  region?: string
  on: boolean
  wish: boolean
  sel: boolean
  km?: number
  canCheck: boolean
  onOpen: (p: Place) => void
  onTick: (p: Place) => void
  onCheck: (p: Place) => void
}
const PlaceRow = memo(function PlaceRow({ p, region, on, wish, sel, km, canCheck, onOpen, onTick, onCheck }: RowProps) {
  const where = p.obec?.split(' · ')[0] ?? region
  return (
    <li className={sel ? 'sel' : ''}>
      <button className="place-row" onClick={() => onOpen(p)}>
        <CatDot cat={p.cat} on={on} />
        <span className="place-text">
          <span className="place-name">{p.name}</span>
          <span className="place-meta">
            {!on && wish && (
              <span className="heart" title="Chcem navštíviť">
                <Icon name="heart" size={15} fill />
              </span>
            )}
            {km !== undefined && <strong>{fmtKm(km)}, </strong>}
            {[catOne(p), where !== p.name ? where : region, p.unesco && 'UNESCO', p.tier === 'bonus' && 'bonus'].filter(Boolean).join(', ')}
          </span>
        </span>
      </button>
      {canCheck && (
        <button className="btn btn-small btn-primary" onClick={() => onCheck(p)}>
          Som tu
        </button>
      )}
      <button className={'check' + (on ? ' on' : '')} onClick={() => onTick(p)} aria-pressed={on} aria-label={`${p.name}: bol som tu`}>
        <span>
          <Icon name="check" size={18} width={3.2} />
        </span>
      </button>
    </li>
  )
})

function Empty({ f, reset }: { f: Filters; reset: () => void }) {
  const [title, text] =
    f.show === 'wish' && !f.q
      ? ['Zatiaľ nič nechceš?', 'Otvor miesto, ktoré ťa láka, a ťukni na srdce. Uloží sa sem.']
      : f.show === 'done' && !f.q
        ? ['Tu ešte nemáš nič', 'Prepni na Všetky a odškrtni miesta, kde si už bol.']
        : f.show === 'todo' && !f.q
          ? ['Máš všetko', 'V tomto výbere ti nechýba ani jedno miesto.']
          : ['Nič sa nenašlo', 'Skús kratšie slovo alebo zruš filtre.']
  return (
    <div className="empty">
      <strong>{title}</strong>
      <span>{text}</span>
      {(f.cats.length > 0 || f.region > 0 || f.q || f.show !== 'all') && (
        <button className="btn btn-soft btn-small" onClick={reset}>
          Ukázať všetky miesta
        </button>
      )}
    </div>
  )
}
