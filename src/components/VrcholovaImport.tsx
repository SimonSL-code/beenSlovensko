import { useState } from 'react'
import { distanceKm } from '../lib/geo'
import { fmtDate, type Place } from '../lib/data'
import { useStore } from '../lib/store'
import { CatDot } from './Icon'

// Vrcholová kniha – sesterská appka na zdolané vrcholy (verejné profily sú čitateľné cez REST)
const VK_URL = 'https://btygarfbgcdpjlmnbtln.supabase.co/rest/v1'
const VK_KEY = 'sb_publishable_g1EEOX9wfZlXZiX4vcPVTg_zxC60rgT'
const MATCH_KM = 0.8

async function vk<T>(path: string): Promise<T> {
  const r = await fetch(`${VK_URL}/${path}`, { headers: { apikey: VK_KEY, Authorization: `Bearer ${VK_KEY}` } })
  if (!r.ok) throw new Error(String(r.status))
  return r.json() as Promise<T>
}

type Match = { place: Place; peak: string; date: string | null; have: boolean }

export function VrcholovaImport() {
  const { data, visits, profile, importVisits, toast } = useStore()
  const [user, setUser] = useState(profile?.username ?? '')
  const [busy, setBusy] = useState(false)
  const [matches, setMatches] = useState<Match[] | null>(null)
  const [total, setTotal] = useState(0)
  const [err, setErr] = useState<string | null>(null)
  if (!data) return null

  const load = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setErr(null)
    setMatches(null)
    try {
      const prof = await vk<{ id: string }[]>(`profiles?select=id&username=eq.${encodeURIComponent(user.trim().toLowerCase())}`)
      if (!prof.length) throw new Error('Profil sa nenašiel alebo nie je verejný')
      const vs = await vk<{ peak_id: number; visited_on: string | null }[]>(`visits?select=peak_id,visited_on&user_id=eq.${prof[0].id}`)
      setTotal(vs.length)
      if (!vs.length) {
        setMatches([])
        return
      }
      const peaks = await vk<{ id: number; name: string; lat: number; lon: number }[]>(`peaks?select=id,name,lat,lon&id=in.(${vs.map((v) => v.peak_id).join(',')})`)
      const byId = new Map(peaks.map((p) => [p.id, p]))
      const ours = data.places.filter((p) => p.cat === 'vrcholy' || p.cat === 'rozhladne')
      const out = new Map<number, Match>()
      for (const v of vs) {
        const pk = byId.get(v.peak_id)
        if (!pk) continue
        let best: Place | null = null
        let bd = MATCH_KM
        for (const p of ours) {
          const d = distanceKm(pk.lat, pk.lon, p.lat, p.lon)
          if (d < bd) {
            bd = d
            best = p
          }
        }
        if (best && !out.has(best.id)) out.set(best.id, { place: best, peak: pk.name, date: v.visited_on, have: visits.has(best.id) })
      }
      setMatches([...out.values()].sort((a, b) => Number(a.have) - Number(b.have) || a.place.name.localeCompare(b.place.name, 'sk')))
    } catch (e) {
      setErr((e as Error).message.match(/^\d+$/) ? 'Vrcholová kniha neodpovedá, skús neskôr' : (e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const doImport = async () => {
    if (!matches) return
    const n = await importVisits(matches.filter((m) => !m.have).map((m) => ({ id: m.place.id, date: m.date })))
    toast(n ? `Pridaných ${n} návštev z Vrcholovej knihy` : 'Všetko už máš')
    setMatches(matches.map((m) => ({ ...m, have: true })))
  }

  const fresh = matches?.filter((m) => !m.have).length ?? 0
  return (
    <section className="card form">
      <h2>Vrcholová kniha</h2>
      <p className="muted small">Načíta tvoje zdolané vrcholy z verejného profilu vo Vrcholovej knihe a pridá ich sem (strechy pohorí, tatranské štíty, rozhľadne na vrcholoch).</p>
      <form className="row-inline" onSubmit={load}>
        <input value={user} onChange={(e) => setUser(e.target.value)} placeholder="používateľské meno vo Vrcholovej knihe" aria-label="Meno vo Vrcholovej knihe" required />
        <button className="btn btn-ghost" disabled={busy || !user.trim()}>
          {busy ? 'Načítavam…' : 'Načítať'}
        </button>
      </form>
      {err && <p className="error">{err}</p>}
      {matches && (
        <>
          <p className="small">
            Vrcholov v knihe: <strong>{total}</strong>, z toho sa zhoduje s miestami tu: <strong>{matches.length}</strong>
            {fresh > 0 && <>, nových: <strong>{fresh}</strong></>}
          </p>
          {matches.length > 0 && (
            <ul className="recent">
              {matches.map((m) => (
                <li key={m.place.id}>
                  <CatDot cat={m.place.cat} size={38} on={m.have} />
                  <span className="grow">
                    {m.place.name}
                    {m.peak !== m.place.name && <span className="muted small"> ({m.peak})</span>}
                  </span>
                  <span className="muted small">{m.date ? fmtDate(m.date) : ''}</span>
                </li>
              ))}
            </ul>
          )}
          {fresh > 0 && (
            <button className="btn btn-primary" onClick={doImport}>
              Pridať {fresh} {fresh === 1 ? 'návštevu' : fresh < 5 ? 'návštevy' : 'návštev'}
            </button>
          )}
        </>
      )}
    </section>
  )
}
