import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ProgressView } from '../components/Progress'
import { fmtDate } from '../lib/data'
import { buildShareCard, shareOrDownload } from '../lib/shareCard'
import { useStore } from '../lib/store'

export function Stats() {
  const { data, visits, session, profile, wishlist, toast } = useStore()
  const [preview, setPreview] = useState<{ blob: Blob; url: string } | null>(null)
  const [busy, setBusy] = useState(false)
  if (!data) return null
  const recent = [...visits]
    .map(([id, v]) => ({ p: data.byId.get(id), date: v.date, verified: v.verified }))
    .filter((x) => x.p)
    .sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''))
    .slice(0, 12)
  const wish = [...wishlist].filter((id) => !visits.has(id)).map((id) => data.byId.get(id)).filter((p) => !!p)

  const link = session && profile?.is_public ? `${location.origin}/u/${profile.username}` : location.origin
  const who = profile ? profile.display_name || `@${profile.username}` : 'Môj pokrok'

  const makeCard = async () => {
    setBusy(true)
    try {
      const blob = await buildShareCard(data, visits, who, link)
      if (preview) URL.revokeObjectURL(preview.url)
      setPreview({ blob, url: URL.createObjectURL(blob) })
    } catch {
      toast('Obrázok sa nepodarilo vytvoriť')
    } finally {
      setBusy(false)
    }
  }
  const share = async () => {
    if (!preview) return
    const main = data.places.filter((p) => p.tier === 'main')
    const done = main.filter((p) => visits.has(p.id)).length
    const r = await shareOrDownload(preview.blob, `Na Slovensku som videl ${done} z ${main.length} zaujímavostí 🇸🇰`, link)
    if (r === 'downloaded') toast('Obrázok sa stiahol')
  }

  return (
    <div className="page">
      <h1>Môj pokrok</h1>
      {!session && (
        <p className="note">
          Návštevy sa zatiaľ ukladajú len v tomto zariadení. <Link to="/ucet">Prihlás sa</Link>, aby sa synchronizovali medzi mobilom a PC.
        </p>
      )}
      {session && profile?.is_public && (
        <p className="note">
          Tvoj verejný profil: <Link to={`/u/${profile.username}`}>{location.origin}/u/{profile.username}</Link>
        </p>
      )}

      <section className="card">
        <h2>Pochváľ sa</h2>
        {!preview ? (
          <>
            <p className="muted small">Vytvor obrázok s mapou krajov a štatistikami – na Instagram, WhatsApp či Facebook.</p>
            <button className="btn btn-primary" onClick={makeCard} disabled={busy}>
              {busy ? 'Kreslím…' : '🖼️ Vytvoriť obrázok'}
            </button>
          </>
        ) : (
          <>
            <img className="share-preview" src={preview.url} alt="Obrázok s pokrokom na zdieľanie" />
            <div className="share-actions">
              <button className="btn btn-primary" onClick={share}>
                Zdieľať / stiahnuť
              </button>
              <button className="btn btn-ghost" onClick={makeCard}>
                Obnoviť
              </button>
            </div>
          </>
        )}
      </section>

      <ProgressView data={data} visits={visits} own />

      {wish.length > 0 && (
        <section className="card">
          <h2>♥ Chcem navštíviť ({wish.length})</h2>
          <ul className="recent">
            {wish.map((p) => (
              <li key={p.id}>
                <Link to={`/miesto/${p.slug}`}>
                  {data.catById.get(p.cat)?.icon} {p.name}
                </Link>
                <span className="muted small">{p.obec ?? data.regionById.get(p.region)?.name}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {recent.length > 0 && (
        <section className="card">
          <h2>Posledné návštevy</h2>
          <ul className="recent">
            {recent.map(({ p, date, verified }) => (
              <li key={p!.id}>
                <Link to={`/miesto/${p!.slug}`}>
                  {data.catById.get(p!.cat)?.icon} {p!.name}
                  {verified && <span title="Overené polohou"> 📍</span>}
                </Link>
                <span className="muted small">{date ? fmtDate(date) : 'bez dátumu'}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
