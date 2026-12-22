import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useStore } from '../lib/store'
import { Icon } from './Icon'
import { sb } from '../lib/supabase'

/** GDPR: stiahnutie vlastných dát a zmazanie účtu. */
export function MyData() {
  const { session, data, toast, signOut } = useStore()
  const [confirm, setConfirm] = useState('')
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const uid = session?.user.id
  if (!uid) return null

  const exportData = async () => {
    setBusy(true)
    try {
      const [profile, visits, wishlist, journal, photos, follows, suggestions, reports] = await Promise.all([
        sb.from('profiles').select('username,display_name,is_public').eq('id', uid).maybeSingle(),
        sb.from('visits').select('place_id,visited_on,visited_year,verified,created_at').eq('user_id', uid),
        sb.from('wishlist').select('place_id,created_at').eq('user_id', uid),
        sb.from('journal').select('place_id,note,updated_at').eq('user_id', uid),
        sb.from('visit_photos').select('place_id,path,created_at').eq('user_id', uid),
        sb.from('follows').select('followee_id,created_at').eq('follower_id', uid),
        sb.from('suggestions').select('name,category_id,lat,lon,note,status,created_at').eq('user_id', uid),
        sb.from('place_reports').select('place_id,kind,note,status,created_at').eq('user_id', uid),
      ])
      const name = (id: number) => data?.byId.get(id)?.name ?? null
      const out = {
        exportovane: new Date().toISOString(),
        email: session.user.email,
        profil: profile.data,
        navstevy: (visits.data ?? []).map((v) => ({ ...v, miesto: name(v.place_id) })),
        chcem_navstivit: (wishlist.data ?? []).map((v) => ({ ...v, miesto: name(v.place_id) })),
        dennik: (journal.data ?? []).map((v) => ({ ...v, miesto: name(v.place_id) })),
        fotky: (photos.data ?? []).map((v) => ({ ...v, miesto: name(v.place_id) })),
        sledujem: follows.data ?? [],
        navrhy: suggestions.data ?? [],
        hlasenia: reports.data ?? [],
      }
      const a = document.createElement('a')
      a.href = URL.createObjectURL(new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' }))
      a.download = 'been-slovensko-moje-data.json'
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 4000)
    } catch {
      toast('Export sa nepodaril')
    } finally {
      setBusy(false)
    }
  }

  const deleteAccount = async () => {
    setBusy(true)
    try {
      const { data: ph } = await sb.from('visit_photos').select('path').eq('user_id', uid)
      const paths = (ph ?? []).map((p) => p.path as string)
      for (let i = 0; i < paths.length; i += 100) await sb.storage.from('visit-photos').remove(paths.slice(i, i + 100))
      const { error } = await sb.rpc('delete_my_account')
      if (error) throw error
      localStorage.removeItem('bs-guest-visits')
      localStorage.removeItem('bs-guest-wish')
      for (const k of Object.keys(localStorage)) if (k.startsWith('bs-year-')) localStorage.removeItem(k)
      await signOut()
      toast('Účet aj všetky dáta sú zmazané')
    } catch {
      toast('Účet sa nepodarilo zmazať, skús znova')
      setBusy(false)
    }
  }

  return (
    <section className="card form">
      <h2>Moje dáta</h2>
      <p className="muted small">
        Čo ukladáme a kto to vidí, nájdeš v <Link to="/sukromie">zásadách ochrany súkromia</Link>.
      </p>
      <button className="btn btn-ghost" onClick={exportData} disabled={busy}>
        <Icon name="download" size={18} />
        Stiahnuť moje dáta
      </button>
      {!asking ? (
        <button className="link-btn danger" onClick={() => setAsking(true)}>
          Zmazať účet…
        </button>
      ) : (
        <div className="danger-zone">
          <p className="small">
            Natrvalo sa zmaže účet, všetky návštevy, denník aj fotky. Nedá sa to vrátiť. Pre potvrdenie napíš <strong>ZMAZAŤ</strong>.
          </p>
          <input value={confirm} onChange={(e) => setConfirm(e.target.value)} aria-label="Potvrdenie zmazania" autoComplete="off" />
          <div className="row-inline">
            <button className="btn btn-danger" disabled={busy || confirm.trim().toUpperCase() !== 'ZMAZAŤ'} onClick={deleteAccount}>
              {busy ? 'Mažem…' : 'Natrvalo zmazať účet'}
            </button>
            <button
              className="btn btn-ghost"
              onClick={() => {
                setAsking(false)
                setConfirm('')
              }}
            >
              Zrušiť
            </button>
          </div>
        </div>
      )}
    </section>
  )
}
