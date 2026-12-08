import L from 'leaflet'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { getPosition } from '../lib/geo'
import { useStore } from '../lib/store'
import { sb } from '../lib/supabase'

type Sug = {
  id: number
  name: string
  category_id: string
  lat: number
  lon: number
  note: string | null
  wikipedia_url: string | null
  status: 'pending' | 'approved' | 'rejected'
  place_id: number | null
  created_at: string
  user_id: string
}
const STATUS = { pending: 'čaká na schválenie', approved: 'schválené', rejected: 'zamietnuté' }

function PickMap({ value, onChange }: { value: [number, number] | null; onChange: (v: [number, number]) => void }) {
  const el = useRef<HTMLDivElement>(null)
  const map = useRef<L.Map | null>(null)
  const mk = useRef<L.CircleMarker | null>(null)
  const cb = useRef(onChange)
  cb.current = onChange
  useEffect(() => {
    if (!el.current || map.current) return
    const m = L.map(el.current, { minZoom: 6 }).fitBounds([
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

export function Suggest() {
  const { data, session, profile, toast, refreshData } = useStore()
  const [name, setName] = useState('')
  const [cat, setCat] = useState('')
  const [pos, setPos] = useState<[number, number] | null>(null)
  const [note, setNote] = useState('')
  const [wiki, setWiki] = useState('')
  const [busy, setBusy] = useState(false)
  const [mine, setMine] = useState<Sug[]>([])
  const [pending, setPending] = useState<Sug[]>([])
  const uid = session?.user.id

  const load = useCallback(async () => {
    if (!uid) return
    const { data: rows } = await sb.from('suggestions').select('*').order('created_at', { ascending: false }).limit(200)
    const all = (rows ?? []) as Sug[]
    setMine(all.filter((s) => s.user_id === uid))
    setPending(profile?.is_admin ? all.filter((s) => s.status === 'pending') : [])
  }, [uid, profile?.is_admin])
  useEffect(() => {
    void load()
  }, [load])

  if (!data) return null
  if (!session)
    return (
      <div className="page narrow">
        <h1>Navrhni miesto</h1>
        <p>
          Chýba ti tu niečo? Na navrhovanie miest sa <Link to="/ucet">prihlás</Link>.
        </p>
      </div>
    )

  const gps = async () => {
    try {
      const p = await getPosition()
      setPos([+p.coords.latitude.toFixed(6), +p.coords.longitude.toFixed(6)])
    } catch {
      toast('Polohu sa nepodarilo zistiť')
    }
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!pos) return toast('Klikni na mapu, kde miesto leží')
    setBusy(true)
    const { error } = await sb.from('suggestions').insert({
      user_id: uid,
      name: name.trim(),
      category_id: cat,
      lat: pos[0],
      lon: pos[1],
      note: note.trim() || null,
      wikipedia_url: wiki.trim() || null,
    })
    setBusy(false)
    if (error) return toast(error.message.includes('wikipedia') ? 'Odkaz musí byť z wikipedia.org' : 'Návrh sa nepodarilo odoslať')
    toast('Ďakujeme! Návrh čaká na schválenie.')
    setName('')
    setNote('')
    setWiki('')
    setPos(null)
    void load()
  }

  const review = async (s: Sug, approve: boolean, tier: 'main' | 'bonus' = 'bonus') => {
    const { data: r, error } = await sb.rpc('review_suggestion', { p_id: s.id, p_approve: approve, p_tier: tier })
    if (error) return toast(error.message)
    toast(approve ? `Pridané: ${s.name}` : 'Zamietnuté')
    if (approve && r) await refreshData()
    void load()
  }

  const catName = (id: string) => {
    const c = data.catById.get(id)
    return c ? `${c.icon} ${c.name}` : id
  }

  return (
    <div className="page narrow">
      <h1>Navrhni miesto</h1>
      <p className="muted">Chýba tu hrad, vodopád či rozhľadňa? Navrhni ich – po schválení pribudnú na mapu.</p>
      <form className="card form" onSubmit={submit}>
        <label>
          Názov
          <input value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={120} placeholder="napr. Rozhľadňa na Kamzíku" />
        </label>
        <label>
          Kategória
          <select value={cat} onChange={(e) => setCat(e.target.value)} required>
            <option value="" disabled>
              Vyber…
            </option>
            {data.categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.icon} {c.name}
              </option>
            ))}
          </select>
        </label>
        <div>
          <div className="row-head">
            <span>Poloha {pos ? <small className="muted">({pos[0]}, {pos[1]})</small> : <small className="muted">– klikni do mapy</small>}</span>
            <button type="button" className="link-btn" onClick={gps}>
              📍 moja poloha
            </button>
          </div>
          <PickMap value={pos} onChange={setPos} />
        </div>
        <label>
          Prečo sem patrí? <small className="muted">(nepovinné)</small>
          <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={1000} />
        </label>
        <label>
          Odkaz na Wikipédiu <small className="muted">(nepovinné)</small>
          <input type="url" value={wiki} onChange={(e) => setWiki(e.target.value)} placeholder="https://sk.wikipedia.org/wiki/…" />
        </label>
        <button className="btn btn-primary" disabled={busy || !name.trim() || !cat}>
          Odoslať návrh
        </button>
      </form>

      {profile?.is_admin && (
        <section className="card">
          <h2>Na schválenie ({pending.length})</h2>
          {!pending.length && <p className="muted">Nič nečaká.</p>}
          <ul className="suggest-list">
            {pending.map((s) => (
              <li key={s.id}>
                <strong>{s.name}</strong>
                <span className="muted small">
                  {catName(s.category_id)} ·{' '}
                  <a href={`https://www.freemap.sk/?map=16/${s.lat}/${s.lon}&layers=X`} target="_blank" rel="noreferrer">
                    mapa ↗
                  </a>
                  {s.wikipedia_url && (
                    <>
                      {' · '}
                      <a href={s.wikipedia_url} target="_blank" rel="noreferrer">
                        Wikipédia ↗
                      </a>
                    </>
                  )}
                </span>
                {s.note && <span className="small">{s.note}</span>}
                <div className="row">
                  <button className="btn btn-small btn-primary" onClick={() => review(s, true, 'main')}>
                    Schváliť (hlavné)
                  </button>
                  <button className="btn btn-small btn-ghost" onClick={() => review(s, true, 'bonus')}>
                    Schváliť (bonus)
                  </button>
                  <button className="btn btn-small btn-ghost" onClick={() => review(s, false)}>
                    Zamietnuť
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {mine.length > 0 && (
        <section className="card">
          <h2>Moje návrhy</h2>
          <ul className="suggest-list">
            {mine.map((s) => {
              const p = s.place_id ? data.byId.get(s.place_id) : null
              return (
                <li key={s.id}>
                  <div className="row">
                    <strong>{p ? <Link to={`/miesto/${p.slug}`}>{s.name}</Link> : s.name}</strong>
                    <span className={'status ' + s.status}>{STATUS[s.status]}</span>
                  </div>
                  <span className="muted small">{catName(s.category_id)}</span>
                </li>
              )
            })}
          </ul>
        </section>
      )}
    </div>
  )
}
