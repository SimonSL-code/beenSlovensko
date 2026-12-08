import { useState } from 'react'
import { Link } from 'react-router-dom'
import type { Place } from '../lib/data'
import { useStore } from '../lib/store'
import { sb } from '../lib/supabase'
import { PickMap } from './PickMap'

export const REPORT_KINDS = {
  poloha: 'Zlá poloha na mape',
  zatvorene: 'Zatvorené / neprístupné / zaniklo',
  nazov: 'Zlý názov, popis alebo fotky',
  duplicita: 'Je tu dvakrát',
  ine: 'Iné',
} as const
export type ReportKind = keyof typeof REPORT_KINDS

/** Nahlásenie chyby pri mieste – ide správcovi na schválenie. */
export function ReportForm({ place, onDone }: { place: Place; onDone: () => void }) {
  const { session, toast } = useStore()
  const [kind, setKind] = useState<ReportKind>('poloha')
  const [note, setNote] = useState('')
  const [pos, setPos] = useState<[number, number] | null>(null)
  const [busy, setBusy] = useState(false)

  if (!session)
    return (
      <p className="muted small">
        Na nahlásenie chyby sa <Link to="/ucet">prihlás</Link>.
      </p>
    )

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (kind === 'poloha' && !pos && !note.trim()) return toast('Klikni do mapy na správne miesto alebo napíš poznámku')
    setBusy(true)
    const { error } = await sb.from('place_reports').insert({
      user_id: session.user.id,
      place_id: place.id,
      kind,
      note: note.trim() || null,
      lat: kind === 'poloha' && pos ? pos[0] : null,
      lon: kind === 'poloha' && pos ? pos[1] : null,
    })
    setBusy(false)
    if (error) return toast('Hlásenie sa nepodarilo odoslať')
    toast('Ďakujeme, pozrieme sa na to.')
    onDone()
  }

  return (
    <form className="report form card" onSubmit={submit}>
      <h3>Nahlásiť chybu</h3>
      <label>
        Čo je zle?
        <select value={kind} onChange={(e) => setKind(e.target.value as ReportKind)}>
          {Object.entries(REPORT_KINDS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </label>
      {kind === 'poloha' && (
        <div>
          <span className="small">Klikni na správne miesto {pos && <small className="muted">({pos[0]}, {pos[1]})</small>}</span>
          <PickMap value={pos} onChange={setPos} center={[place.lat, place.lon]} />
        </div>
      )}
      <label>
        Poznámka <small className="muted">{kind === 'poloha' ? '(nepovinné)' : ''}</small>
        <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={1000} placeholder="napr. hrad je zatvorený od roku 2024, vstup len zvonka" />
      </label>
      <div className="row-inline">
        <button className="btn btn-primary" disabled={busy}>
          Odoslať
        </button>
        <button type="button" className="btn btn-ghost" onClick={onDone}>
          Zrušiť
        </button>
      </div>
    </form>
  )
}
