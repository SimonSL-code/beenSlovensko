import { useEffect, useState } from 'react'
import { fmtDate, loadPlaceDetail, type Place, type PlaceDetail as PD } from '../lib/data'
import { Gallery } from './Gallery'
import { Journal } from './Journal'
import { ReportForm } from './ReportForm'
import { CHECKIN_RADIUS_KM, distanceKm, fmtKm, getPosition } from '../lib/geo'
import { useStore } from '../lib/store'

export function PlaceDetail({ place, onClose, onFocus }: { place: Place; onClose: () => void; onFocus: () => void }) {
  const { data, visits, toggleVisit, setVisitDate, session, wishlist, toggleWish, checkIn, toast } = useStore()
  const [detail, setDetail] = useState<PD | null>(null)
  const [checking, setChecking] = useState(false)
  const [reporting, setReporting] = useState(false)
  const wished = wishlist.has(place.id)

  const doCheckIn = async () => {
    setChecking(true)
    try {
      const pos = await getPosition()
      const d = distanceKm(pos.coords.latitude, pos.coords.longitude, place.lat, place.lon)
      // tolerancia: polomer + presnosť GPS (max. 300 m navyše)
      const limit = CHECKIN_RADIUS_KM + Math.min(pos.coords.accuracy, 300) / 1000
      if (d <= limit) await checkIn(place.id)
      else toast(`Si ${fmtKm(d)} od miesta. Check-in funguje do ${fmtKm(CHECKIN_RADIUS_KM)}.`)
    } catch (e) {
      toast((e as GeolocationPositionError)?.code === 1 ? 'Povoľ prístup k polohe v prehliadači' : 'Polohu sa nepodarilo zistiť')
    } finally {
      setChecking(false)
    }
  }
  const [err, setErr] = useState(false)
  const visit = visits.get(place.id)
  const cat = data!.catById.get(place.cat)
  const region = data!.regionById.get(place.region)
  const challenges = data!.challenges.filter((c) => c.places.includes(place.id))

  useEffect(() => {
    setReporting(false)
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
        {visit?.verified && <span className="chip chip-verified">📍 overené</span>}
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
        <div className="visit-actions">
          {!visit?.verified && (
            <button className="btn btn-small btn-ghost" onClick={doCheckIn} disabled={checking} title="Over návštevu polohou (do 500 m)">
              {checking ? '⏳ Zisťujem polohu…' : '📍 Som tu – check-in'}
            </button>
          )}
          {!visit && (
            <button className={'btn btn-small btn-ghost wish' + (wished ? ' on' : '')} onClick={() => toggleWish(place.id)} aria-pressed={wished}>
              {wished ? '♥ Chcem navštíviť' : '♡ Chcem navštíviť'}
            </button>
          )}
        </div>
        {!session && <p className="muted small">Ukladá sa v tomto zariadení. Po prihlásení sa návštevy zosynchronizujú.</p>}
      </div>

      {detail?.description ? (
        <p className="desc">{detail.description}</p>
      ) : err ? (
        <p className="muted">Popis sa nepodarilo načítať.</p>
      ) : detail ? null : (
        <p className="muted">Načítavam…</p>
      )}

      {detail && (detail.opening_hours || detail.fee || detail.website || detail.phone) && (
        <dl className="facts">
          {detail.opening_hours && (
            <>
              <dt>Otváracie hodiny</dt>
              <dd>{fmtHours(detail.opening_hours)}</dd>
            </>
          )}
          {detail.fee && (
            <>
              <dt>Vstupné</dt>
              <dd>{detail.fee === 'yes' ? 'spoplatnené' : detail.fee === 'no' ? 'zadarmo' : detail.fee}</dd>
            </>
          )}
          {detail.website && (
            <>
              <dt>Web</dt>
              <dd>
                <a href={detail.website} target="_blank" rel="noreferrer">
                  {detail.website.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')}
                </a>
              </dd>
            </>
          )}
          {detail.phone && (
            <>
              <dt>Telefón</dt>
              <dd>
                <a href={`tel:${detail.phone.replace(/\s/g, '')}`}>{detail.phone}</a>
              </dd>
            </>
          )}
          <dd className="muted tiny">Údaje z OpenStreetMap – pred cestou over na webe.</dd>
        </dl>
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

      {visit && <Journal placeId={place.id} />}

      {reporting ? (
        <ReportForm place={place} onDone={() => setReporting(false)} />
      ) : (
        <button className="link-btn report-link" onClick={() => setReporting(true)}>
          ⚑ Nahlásiť chybu
        </button>
      )}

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

const MONTHS: Record<string, string> = { Jan: 'jan', Feb: 'feb', Mar: 'mar', Apr: 'apr', May: 'máj', Jun: 'jún', Jul: 'júl', Aug: 'aug', Sep: 'sep', Oct: 'okt', Nov: 'nov', Dec: 'dec' }
const DAYS: Record<string, string> = { Mo: 'po', Tu: 'ut', We: 'st', Th: 'št', Fr: 'pi', Sa: 'so', Su: 'ne', PH: 'sviatky' }
/** Ľahký preklad OSM opening_hours do slovenčiny (bez plného parsera). */
function fmtHours(s: string) {
  if (s === '24/7') return 'nonstop'
  return s
    .replace(/\b(Mo|Tu|We|Th|Fr|Sa|Su|PH)\b/g, (d) => DAYS[d])
    .replace(/\boff\b/g, 'zatvorené')
    .replace(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\b/g, (m) => MONTHS[m])
    .replace(/;\s*/g, ' · ')
}
