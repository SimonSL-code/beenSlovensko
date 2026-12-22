import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { CatDot, Icon } from '../components/Icon'
import { InstallHint } from '../components/InstallHint'
import { Band } from '../components/Print'
import { ProgressView } from '../components/Progress'
import { visitWhen, type Place } from '../lib/data'
import { buildShareCard, shareOrDownload } from '../lib/shareCard'
import { useStore } from '../lib/store'
import { currentRecapYear, yearOf } from '../lib/year'

export function Stats() {
  const { data, visits, session, profile, wishlist, toast } = useStore()
  const [preview, setPreview] = useState<{ blob: Blob; url: string } | null>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => () => void (preview && URL.revokeObjectURL(preview.url)), [preview])
  if (!data) return null
  const recent = [...visits]
    .map(([id, v]) => ({ p: data.byId.get(id), v }))
    .filter((x): x is { p: Place; v: typeof x.v } => !!x.p && !!yearOf(x.v))
    .sort((a, b) => (b.v.date ?? `${b.v.year}-00`).localeCompare(a.v.date ?? `${a.v.year}-00`))
    .slice(0, 10)
  const wish = [...wishlist].filter((id) => !visits.has(id)).map((id) => data.byId.get(id)).filter((p) => !!p)
  const link = session && profile?.is_public ? `${location.origin}/u/${profile.username}` : location.origin
  const year = currentRecapYear()

  const makeCard = async () => {
    setBusy(true)
    try {
      const blob = await buildShareCard(data, visits, profile?.display_name || 'Moje Slovensko', link)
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
    if ((await shareOrDownload(preview.blob, `Na Slovensku som bol na ${done} z ${main.length} miest.`, link)) === 'downloaded') toast('Obrázok je stiahnutý')
  }

  return (
    <div className="page">
      <div className="page-head">
        <h1>Môj pokrok</h1>
        {visits.size > 0 && !preview && (
          <button className="btn btn-primary btn-small" onClick={makeCard} disabled={busy}>
            <Icon name="share" size={18} />
            {busy ? 'Kreslím…' : 'Zdieľať'}
          </button>
        )}
      </div>
      <InstallHint />
      {preview && (
        <section className="card" aria-label="Obrázok na zdieľanie">
          <img className="share-preview" src={preview.url} alt="Obrázok s mapou krajov a počtom navštívených miest" />
          <div className="share-actions">
            <button className="btn btn-primary" onClick={share}>
              Zdieľať alebo stiahnuť
            </button>
            <button className="btn btn-ghost" onClick={() => setPreview(null)}>
              Zavrieť
            </button>
          </div>
        </section>
      )}
      {!visits.size ? (
        <div className="card empty">
          <strong>Mapa čaká na prvé miesto</strong>
          <span>Odškrtni, kde si už bol, a kraje sa ti začnú potláčať vzorom.</span>
          <Link className="btn btn-primary" to="/">
            Odškrtnúť prvé miesto
          </Link>
        </div>
      ) : (
        <Link className="year-card" to={`/rok/${year}`}>
          <Band height={40} />
          <strong>Môj rok {year}</strong>
          <p>Koľko nových miest ti pribudlo, kde a čo bolo najvyššie. Aj ako obrázok na zdieľanie.</p>
          <span className="btn btn-small btn-paper">Pozrieť</span>
        </Link>
      )}
      {!session && visits.size > 0 && (
        <p className="note">
          Návštevy sú zatiaľ len v tomto zariadení. <Link to="/ucet">Prihlás sa</Link> a budeš ich mať aj na ostatných.
        </p>
      )}

      <ProgressView data={data} visits={visits} own />

      {wish.length > 0 && (
        <section className="card" style={{ marginTop: 14 }}>
          <h2>
            Chcem navštíviť <small>{wish.length}</small>
          </h2>
          <PlaceLinks rows={wish.map((p) => ({ p, note: data.regionById.get(p.region)?.name ?? '' }))} />
        </section>
      )}
      {recent.length > 0 && (
        <section className="card" style={{ marginTop: 14 }}>
          <h2>Posledné návštevy</h2>
          <PlaceLinks rows={recent.map(({ p, v }) => ({ p, note: visitWhen(v), on: true }))} />
        </section>
      )}
    </div>
  )
}

export function PlaceLinks({ rows }: { rows: { p: Place; note: string; on?: boolean }[] }) {
  return (
    <ul className="recent">
      {rows.map(({ p, note, on }) => (
        <li key={p.id}>
          <CatDot cat={p.cat} size={38} on={on} />
          <Link to={`/miesto/${p.slug}`}>{p.name}</Link>
          <span className="muted small">{note}</span>
        </li>
      ))}
    </ul>
  )
}
