import { Link } from 'react-router-dom'
import { ProgressView } from '../components/Progress'
import { fmtDate } from '../lib/data'
import { useStore } from '../lib/store'

export function Stats() {
  const { data, visits, session, profile } = useStore()
  if (!data) return null
  const visited = new Set(visits.keys())
  const recent = [...visits]
    .map(([id, v]) => ({ p: data.byId.get(id), date: v.date }))
    .filter((x) => x.p)
    .sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''))
    .slice(0, 12)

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
      <ProgressView data={data} visited={visited} own />
      {recent.length > 0 && (
        <section className="card">
          <h2>Posledné návštevy</h2>
          <ul className="recent">
            {recent.map(({ p, date }) => (
              <li key={p!.id}>
                <Link to={`/miesto/${p!.slug}`}>
                  {data.catById.get(p!.cat)?.icon} {p!.name}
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
