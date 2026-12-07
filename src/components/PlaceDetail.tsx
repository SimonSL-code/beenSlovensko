import { useEffect, useState } from 'react'
import { fmtDate, loadPlaceDetail, type Place, type PlaceDetail as PD } from '../lib/data'
import { Gallery } from './Gallery'
import { useStore } from '../lib/store'

export function PlaceDetail({ place, onClose, onFocus }: { place: Place; onClose: () => void; onFocus: () => void }) {
  const { data, visits, toggleVisit, setVisitDate, session } = useStore()
  const [detail, setDetail] = useState<PD | null>(null)
  const [err, setErr] = useState(false)
  const visit = visits.get(place.id)
  const cat = data!.catById.get(place.cat)
  const region = data!.regionById.get(place.region)
  const challenges = data!.challenges.filter((c) => c.places.includes(place.id))

  useEffect(() => {
    setDetail(null)
    setErr(false)
    loadPlaceDetail(place.id, place).then(setDetail).catch(() => setErr(true))
  }, [place])

  return (
    <article className="detail" aria-labelledby="detail-title">
      <header className="detail-head">
        <span className="chip" style={{ background: cat?.color }}>
          {cat?.icon} {cat?.name}
        </span>
        {place.unesco && <span className="chip chip-unesco">UNESCO</span>}
        {place.subtype === 'spristupnena' && <span className="chip chip-soft">sprístupnená</span>}
        {place.tier === 'bonus' && <span className="chip chip-soft">bonus</span>}
        <button className="icon-btn close" onClick={onClose} aria-label="Zavrieť detail">
          ✕
        </button>
      </header>
      <h2 id="detail-title">{place.name}</h2>
      <p className="muted">
        {place.obec ?? '—'} · {region?.name}{' '}
        <button className="link-btn" onClick={onFocus}>
          ukázať na mape
        </button>
      </p>

      {detail && <Gallery wiki={place.wiki} qid={detail.wikidata} name={place.name} obec={place.obec} />}

      <div className={'visit-box' + (visit ? ' is-visited' : '')}>
        <button className={'btn ' + (visit ? 'btn-visited' : 'btn-primary')} onClick={() => toggleVisit(place.id)} aria-pressed={!!visit}>
          {visit ? '✓ Bol som tu' : 'Bol som tu'}
        </button>
        {visit && (
          <label className="date-field">
            Dátum návštevy
            <input type="date" value={visit.date ?? ''} max={new Date().toISOString().slice(0, 10)} onChange={(e) => setVisitDate(place.id, e.target.value || null)} />
          </label>
        )}
        {visit?.date && <span className="muted small">navštívené {fmtDate(visit.date)}</span>}
        {!session && <p className="muted small">Ukladá sa v tomto zariadení. Po prihlásení sa návštevy zosynchronizujú.</p>}
      </div>

      {detail?.description ? (
        <p className="desc">{detail.description}</p>
      ) : err ? (
        <p className="muted">Popis sa nepodarilo načítať.</p>
      ) : detail ? null : (
        <p className="muted">Načítavam…</p>
      )}

      <div className="links">
        {place.wiki && (
          <a className="btn btn-ghost" href={place.wiki} target="_blank" rel="noreferrer">
            Wikipédia ↗
          </a>
        )}
        <a className="btn btn-ghost" href={`https://www.freemap.sk/?map=16/${place.lat}/${place.lon}&layers=X`} target="_blank" rel="noreferrer">
          Freemap ↗
        </a>
        <a className="btn btn-ghost" href={`https://www.google.com/maps/dir/?api=1&destination=${place.lat},${place.lon}`} target="_blank" rel="noreferrer">
          Navigovať ↗
        </a>
      </div>
      {detail?.description && place.wiki && <p className="muted tiny">Popis: Wikipédia, CC BY-SA 4.0</p>}

      {challenges.length > 0 && (
        <div className="detail-challenges">
          <h3>Patrí do výziev</h3>
          <ul>
            {challenges.map((c) => (
              <li key={c.id}>
                {c.icon} {c.name}
              </li>
            ))}
          </ul>
        </div>
      )}
    </article>
  )
}
