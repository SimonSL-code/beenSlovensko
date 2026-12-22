import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { CatDot, Icon } from '../components/Icon'
import { Band } from '../components/Print'
import { useRegionShapes } from '../components/RegionMap'
import { plural, visitWhen } from '../lib/data'
import { project, shapePath, SK_H, SK_W } from '../lib/geo'
import { catOne } from '../lib/labels'
import { buildYearCard, shareOrDownload } from '../lib/shareCard'
import { useStore } from '../lib/store'
import { currentRecapYear, yearOf, yearStats, type YearStats } from '../lib/year'

export function Year() {
  const { rok } = useParams()
  const year = Number(rok)
  const { data, visits } = useStore()
  const key = `bs-year-${year}`
  // miesta bez známeho roka treba najprv roztriediť, inak by prehľad klamal
  const unknown = useMemo(() => [...visits].filter(([, v]) => !yearOf(v)).length, [visits])
  const [picking, setPicking] = useState<boolean | null>(null)
  if (!rok || !/^20\d\d$/.test(rok) || year > new Date().getFullYear()) return <Navigate to={`/rok/${currentRecapYear()}`} replace />
  if (!data) return null
  let confirmed = false
  try {
    confirmed = localStorage.getItem(key) === '1'
  } catch {
    /* nevadí */
  }
  const pick = picking ?? (unknown > 0 && !confirmed)
  const done = () => {
    try {
      localStorage.setItem(key, '1')
    } catch {
      /* nevadí */
    }
    setPicking(false)
  }
  return (
    <div className="page year-page">
      <div className="year">
        <Band height={64} />
        {pick ? <Pick year={year} onDone={done} /> : <Recap key={year} year={year} onEdit={() => setPicking(true)} />}
      </div>
    </div>
  )
}

function Pick({ year, onDone }: { year: number; onDone: () => void }) {
  const { data, visits, setVisitYears } = useStore()
  // len miesta, pri ktorých presný deň nepoznáme; ostatné sú zaradené samy
  const rows = useMemo(
    () =>
      data!.regions
        .map((r) => ({
          r,
          ps: [...visits]
            .filter(([, v]) => !v.date && (!v.year || v.year === year))
            .map(([id]) => data!.byId.get(id)!)
            .filter((p) => p?.region === r.id)
            .sort((a, b) => a.name.localeCompare(b.name, 'sk')),
        }))
        .filter((x) => x.ps.length)
        .sort((a, b) => b.ps.length - a.ps.length),
    // zoznam sa počas vyberania nemá preskupovať
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data, year],
  )
  const [on, setOn] = useState(() => new Set([...visits].filter(([, v]) => !v.date && v.year === year).map(([id]) => id)))
  const [busy, setBusy] = useState(false)
  const dated = [...visits.values()].filter((v) => v.date && yearOf(v) === year).length
  const save = async () => {
    setBusy(true)
    const changes: { id: number; year: number | null }[] = []
    for (const { ps } of rows)
      for (const p of ps) {
        const v = visits.get(p.id)
        if (on.has(p.id) ? v?.year !== year : v?.year === year || v?.legacy) changes.push({ id: p.id, year: on.has(p.id) ? year : null })
      }
    const ok = await setVisitYears(changes)
    setBusy(false)
    if (ok) onDone()
  }
  const n = on.size + dated
  return (
    <div className="year-in">
      <h1>Kde si bol v roku {year}?</h1>
      <p className="lead">
        Pri týchto miestach nevieme, kedy si tam bol. Označ tie z roku {year}, ostatné ostanú v zbierke bez dátumu.
        {dated > 0 && ` ${dated} ${plural(dated, ['miesto s dátumom sme započítali', 'miesta s dátumom sme započítali', 'miest s dátumom sme započítali'])} za teba.`}
      </p>
      <ul className="pick-list">
        {rows.map(({ r, ps }) => [
          <li key={`r${r.id}`} className="group">
            {r.name}
          </li>,
          ...ps.map((p) => (
            <li key={p.id}>
              <button
                aria-pressed={on.has(p.id)}
                onClick={() => {
                  const s = new Set(on)
                  if (!s.delete(p.id)) s.add(p.id)
                  setOn(s)
                }}
              >
                <CatDot cat={p.cat} size={42} />
                <span className="grow">
                  <strong>{p.name}</strong>
                  <small>{catOne(p)}</small>
                </span>
                <span className="tick">
                  <Icon name="check" size={18} width={3.2} />
                </span>
              </button>
            </li>
          )),
        ])}
      </ul>
      <div className="pick-foot">
        <button className="btn btn-big btn-paper" onClick={save} disabled={busy}>
          {busy ? 'Ukladám…' : n ? `Ukázať môj rok, ${n} ${plural(n, ['miesto', 'miesta', 'miest'])}` : `V roku ${year} nikde`}
        </button>
      </div>
    </div>
  )
}

const W = 600
function Recap({ year, onEdit }: { year: number; onEdit: () => void }) {
  const { data, visits, profile, session, toast } = useStore()
  const s = useMemo(() => yearStats(data!, visits, year), [data, visits, year])
  const shapes = useRegionShapes(W)
  const count = useCountUp(s.places.length)
  const [busy, setBusy] = useState(false)
  const undated = [...visits.values()].some((v) => !v.date)

  if (!s.places.length)
    return (
      <div className="year-in">
        <h1>Môj rok {year}</h1>
        <p className="lead">Z roku {year} tu zatiaľ nemáš žiadne miesto. Odškrtni, kde si bol, a pri otázke „Kedy si tu bol?“ zvoľ deň alebo Tento rok.</p>
        <div className="year-foot">
          <Link className="btn btn-big btn-paper" to="/">
            Otvoriť mapu
          </Link>
          {undated && (
            <button className="link-btn" onClick={onEdit}>
              Vybrať z miest bez dátumu
            </button>
          )}
        </div>
      </div>
    )

  const share = async () => {
    setBusy(true)
    try {
      const link = session && profile?.is_public ? `${location.origin}/u/${profile.username}` : location.origin
      const blob = await buildYearCard(s, profile?.display_name ?? null, link)
      const n = s.places.length
      const r = await shareOrDownload(blob, `Môj rok ${year}: ${n} ${plural(n, ['nové miesto', 'nové miesta', 'nových miest'])} na Slovensku.`, link, `moj-rok-${year}.png`)
      if (r === 'downloaded') toast('Obrázok je stiahnutý')
    } catch {
      toast('Obrázok sa nepodarilo vytvoriť')
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="year-in">
      <h1>Môj rok {year}</h1>
      <div className={'year-count' + (s.places.length > 99 ? ' big3' : '')}>
        <b aria-hidden>{count}</b>
        <span>
          <span className="sr">{s.places.length} </span>
          {plural(s.places.length, ['nové miesto', 'nové miesta', 'nových miest'])}
          <br />
          na Slovensku
        </span>
      </div>
      <YearMap s={s} shapes={shapes} />
      <dl className="year-facts">
        {s.facts.map((f, i) => (
          <div key={f.title} style={{ animationDelay: `${0.9 + i * 0.18}s` }}>
            <dt>{f.title}</dt>
            <dd>{f.text}</dd>
          </div>
        ))}
      </dl>
      <div className="year-foot">
        <button className="btn btn-big btn-paper" onClick={share} disabled={busy}>
          <Icon name="share" size={20} />
          {busy ? 'Kreslím obrázok…' : 'Zdieľať môj rok'}
        </button>
        {undated && (
          <button className="link-btn" onClick={onEdit}>
            Upraviť výber miest
          </button>
        )}
      </div>
    </div>
  )
}

function YearMap({ s, shapes }: { s: YearStats; shapes: ReturnType<typeof useRegionShapes> }) {
  const { visits } = useStore()
  const h = Math.round((W * SK_H) / SK_W)
  // bodky pribúdajú v poradí návštev, bez dátumu od západu na východ
  const dots = useMemo(
    () => [...s.places].sort((a, b) => (visits.get(a.id)?.date ?? '9').localeCompare(visits.get(b.id)?.date ?? '9') || a.lon - b.lon),
    [s, visits],
  )
  return (
    <svg className="year-map" viewBox={`-4 -4 ${W + 8} ${h + 8}`} role="img" aria-label={`Mapa ${s.places.length} miest z roku ${s.year}`}>
      {shapes?.map((r) => <path key={r.id} d={shapePath(r)} />)}
      {dots.map((p, i) => {
        const [x, y] = project(p.lon, p.lat, W / SK_W)
        return (
          <circle key={p.id} cx={x} cy={y} r={dots.length > 60 ? 5 : 6.6} style={{ animationDelay: `${0.15 + (i / dots.length) * 1.1}s` }}>
            <title>{`${p.name}${visitWhen(visits.get(p.id)) ? `, ${visitWhen(visits.get(p.id))}` : ''}`}</title>
          </circle>
        )
      })}
    </svg>
  )
}

function useCountUp(to: number) {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches
  const [n, setN] = useState(still ? to : 0)
  const raf = useRef(0)
  useEffect(() => {
    if (still) return setN(to)
    const t0 = performance.now()
    const f = (t: number) => {
      const k = Math.min(1, (t - t0) / 1100)
      setN(Math.round(to * (1 - (1 - k) ** 3)))
      if (k < 1) raf.current = requestAnimationFrame(f)
    }
    raf.current = requestAnimationFrame(f)
    return () => cancelAnimationFrame(raf.current)
  }, [to, still])
  return n
}
