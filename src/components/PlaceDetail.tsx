import { useEffect, useRef, useState } from 'react'
import { loadPlaceDetail, visitWhen, type Place, type PlaceDetail as PD } from '../lib/data'
import { CHECKIN_RADIUS_KM, distanceKm, fmtKm, getPosition } from '../lib/geo'
import { catOne, challengeCat } from '../lib/labels'
import { useStore } from '../lib/store'
import { Hero } from './Gallery'
import { CatDot, Icon } from './Icon'
import { Journal } from './Journal'
import { ReportForm } from './ReportForm'
import { WhenPicker } from './WhenPicker'

export function PlaceDetail({ place }: { place: Place }) {
  const { data, visits, toggleVisit, session, wishlist, toggleWish, checkIn, toast } = useStore()
  const [detail, setDetail] = useState<PD | null>(null)
  const [err, setErr] = useState(false)
  const [checking, setChecking] = useState(false)
  const [reporting, setReporting] = useState(false)
  const [dating, setDating] = useState(false)
  const title = useRef<HTMLHeadingElement>(null)
  const wished = wishlist.has(place.id)
  const visit = visits.get(place.id)
  const region = data!.regionById.get(place.region)
  const challenges = data!.challenges.filter((c) => c.places.includes(place.id))
  const when = visitWhen(visit)

  useEffect(() => {
    let alive = true
    setReporting(false)
    setDating(false)
    setDetail(null)
    setErr(false)
    title.current?.focus({ preventScroll: true })
    loadPlaceDetail(place.id, place).then(
      (d) => alive && setDetail(d),
      () => alive && setErr(true),
    )
    return () => {
      alive = false
    }
  }, [place])

  const doCheckIn = async () => {
    setChecking(true)
    try {
      const pos = await getPosition()
      const d = distanceKm(pos.coords.latitude, pos.coords.longitude, place.lat, place.lon)
      // tolerancia: polomer + presnosť GPS (max. 300 m navyše)
      const limit = CHECKIN_RADIUS_KM + Math.min(pos.coords.accuracy, 300) / 1000
      if (d <= limit) await checkIn(place.id)
      else toast(`Si ${fmtKm(d)} od miesta. Overiť sa dá do ${fmtKm(CHECKIN_RADIUS_KM)}.`)
    } catch (e) {
      toast((e as GeolocationPositionError)?.code === 1 ? 'Povoľ prístup k polohe v prehliadači' : 'Polohu sa nepodarilo zistiť')
    } finally {
      setChecking(false)
    }
  }

  return (
    <article className="detail" aria-labelledby="detail-title">
      <Hero ready={!!detail || err} wiki={place.wiki} qid={detail?.wikidata ?? null} name={place.name} obec={place.obec} cat={place.cat} />
      <div className="detail-main">
        <header>
          <h1 id="detail-title" ref={title} tabIndex={-1}>
            {place.name}
          </h1>
          <p className="detail-sub">
            {[catOne(place), ...(place.obec ?? '').split(' · '), region?.name].filter(Boolean).join(', ')}
          </p>
          {(place.unesco || place.subtype === 'spristupnena' || place.tier === 'bonus') && (
            <div className="tags">
              {place.unesco && <span className="tag">UNESCO</span>}
              {place.subtype === 'spristupnena' && <span className="tag">Sprístupnená</span>}
              {place.tier === 'bonus' && <span className="tag">Bonusové miesto</span>}
            </div>
          )}
        </header>

        {visit ? (
          <section className="been" aria-label="Moja návšteva">
            <div className="been-top">
              <Icon name={visit.verified ? 'verified' : 'check'} size={30} width={2.6} />
              <div>
                <strong>Bol som tu</strong>
                <span className="sub">{[when || 'bez dátumu', visit.verified && 'overené polohou'].filter(Boolean).join(', ')}</span>
              </div>
              <button className="btn btn-small btn-outline" onClick={() => setDating(!dating)} aria-expanded={dating}>
                {when ? 'Zmeniť' : 'Pridať dátum'}
              </button>
            </div>
            {dating && (
              <>
                <WhenPicker placeId={place.id} />
                <button className="link-btn" onClick={() => toggleVisit(place.id)}>
                  Zrušiť návštevu
                </button>
              </>
            )}
          </section>
        ) : (
          <div className="cta">
            <button className="btn btn-primary btn-big" onClick={() => toggleVisit(place.id)}>
              <Icon name="check" width={3} />
              Bol som tu
            </button>
            <button className="wish" onClick={() => toggleWish(place.id)} aria-pressed={wished} aria-label={wished ? 'Odobrať z miest, ktoré chcem navštíviť' : 'Chcem navštíviť'} title="Chcem navštíviť">
              <Icon name="heart" size={26} fill={wished} />
            </button>
          </div>
        )}

        <div className="quick">
          {!visit?.verified && (
            <button className="btn btn-soft" onClick={doCheckIn} disabled={checking} title="Overí návštevu polohou, funguje do 500 m od miesta">
              <Icon name="locate" size={18} />
              {checking ? 'Hľadám…' : 'Som tu'}
            </button>
          )}
          <a className="btn btn-soft" href={`https://www.google.com/maps/dir/?api=1&destination=${place.lat},${place.lon}`} target="_blank" rel="noreferrer">
            <Icon name="nav" size={18} />
            Navigovať
          </a>
          {detail?.website && (
            <a className="btn btn-soft" href={detail.website} target="_blank" rel="noreferrer">
              <Icon name="web" size={18} />
              Web
            </a>
          )}
        </div>
        {!session && visit && visits.size === 1 && <p className="muted small">Ukladá sa v tomto zariadení. Po prihlásení v Účte sa prenesie aj na ostatné.</p>}

        {detail?.description ? <p className="desc">{detail.description}</p> : err ? <p className="muted">Popis sa nepodarilo načítať. Skús to neskôr.</p> : !detail ? <p className="muted">Načítavam popis…</p> : null}

        {detail && (detail.opening_hours || detail.fee || detail.phone) && (
          <div>
          <dl className="facts">
            {detail.opening_hours && (
              <div>
                <Icon name="clock" size={20} />
                <dt>Otváracie hodiny</dt>
                <dd>{fmtHours(detail.opening_hours)}</dd>
              </div>
            )}
            {detail.fee && (
              <div>
                <Icon name="ticket" size={20} />
                <dt>Vstupné</dt>
                <dd>{detail.fee === 'yes' ? 'Vstup je spoplatnený' : detail.fee === 'no' ? 'Vstup zadarmo' : detail.fee}</dd>
              </div>
            )}
            {detail.phone && (
              <div>
                <Icon name="phone" size={20} />
                <dt>Telefón</dt>
                <dd>
                  <a href={`tel:${detail.phone.replace(/\s/g, '')}`}>{detail.phone}</a>
                </dd>
              </div>
            )}
          </dl>
          <p className="muted tiny">Údaje z OpenStreetMap, pred cestou si ich over.</p>
          </div>
        )}

        {challenges.length > 0 && (
          <ul className="in-challenges" aria-label="Patrí do výziev">
            {challenges.map((c) => (
              <li key={c.id}>
                <CatDot cat={challengeCat(c.id)} size={36} />
                <span>
                  Výzva <strong>{c.name}</strong>, máš {c.places.filter((id) => visits.has(id)).length} z {c.places.length}
                </span>
              </li>
            ))}
          </ul>
        )}

        {visit && <Journal placeId={place.id} />}

        <div className="out-links">
          {place.wiki && (
            <a className="link-btn" href={place.wiki} target="_blank" rel="noreferrer">
              Wikipédia
            </a>
          )}
          <a className="link-btn" href={`https://www.freemap.sk/?map=16/${place.lat}/${place.lon}&layers=X`} target="_blank" rel="noreferrer">
            Freemap
          </a>
          {!reporting && (
            <button className="link-btn" onClick={() => setReporting(true)}>
              Nahlásiť chybu
            </button>
          )}
        </div>
        {reporting && <ReportForm place={place} onDone={() => setReporting(false)} />}
        {detail?.description && place.wiki && <p className="muted tiny">Popis je z Wikipédie, CC BY-SA 4.0.</p>}
      </div>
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
    .replace(/,(?=\S)/g, ', ')
    .split(/;\s*/)
    .map((x, i) => (i ? <span key={i}><br />{x}</span> : x))
}
