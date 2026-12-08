import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { fmtDate } from '../lib/data'
import { useStore } from '../lib/store'
import { sb } from '../lib/supabase'

type Row = { user_id: string; username: string; display_name: string | null; main_count: number; total_count: number; verified_count: number; is_me: boolean }
type FeedRow = { username: string; display_name: string | null; place_id: number; visited_on: string | null; created_at: string; verified: boolean }

function ago(iso: string) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000
  if (s < 3600) return `pred ${Math.max(1, Math.round(s / 60))} min`
  if (s < 86400) return `pred ${Math.round(s / 3600)} h`
  if (s < 86400 * 7) return `pred ${Math.round(s / 86400)} d`
  return new Date(iso).toLocaleDateString('sk-SK')
}

export function Leaderboard() {
  const { session, data } = useStore()
  const [scope, setScope] = useState<'all' | 'following' | 'feed'>('all')
  const [rows, setRows] = useState<Row[] | null>(null)
  const [feed, setFeed] = useState<FeedRow[] | null>(null)
  const [cat, setCat] = useState('')
  const [region, setRegion] = useState(0)
  const [q, setQ] = useState('')
  const [found, setFound] = useState<{ username: string; display_name: string | null }[]>([])
  const total = data?.places.filter((p) => p.tier === 'main' && (!cat || p.cat === cat) && (!region || p.region === region)).length ?? 0

  useEffect(() => {
    if (scope === 'feed') {
      setFeed(null)
      sb.rpc('friends_feed', { p_limit: 60 }).then(({ data }) => setFeed((data as FeedRow[]) ?? []))
      return
    }
    setRows(null)
    sb.rpc('leaderboard', { p_scope: scope, p_limit: 100, p_category: cat || null, p_region: region || null }).then(({ data }) =>
      setRows((data as Row[]) ?? []),
    )
  }, [scope, session, cat, region])

  useEffect(() => {
    if (q.trim().length < 2) return setFound([])
    const t = setTimeout(() => {
      sb.rpc('search_profiles', { p_q: q.trim() }).then(({ data }) => setFound(data ?? []))
    }, 250)
    return () => clearTimeout(t)
  }, [q])

  return (
    <div className="page narrow">
      <h1>Rebríček</h1>
      <div className="tabs" role="tablist">
        <button role="tab" aria-selected={scope === 'all'} className={scope === 'all' ? 'on' : ''} onClick={() => setScope('all')}>
          Všetci
        </button>
        <button
          role="tab"
          aria-selected={scope === 'following'}
          className={scope === 'following' ? 'on' : ''}
          onClick={() => setScope('following')}
          disabled={!session}
          title={session ? '' : 'Najprv sa prihlás'}
        >
          Sledovaní
        </button>
        <button
          role="tab"
          aria-selected={scope === 'feed'}
          className={scope === 'feed' ? 'on' : ''}
          onClick={() => setScope('feed')}
          disabled={!session}
          title={session ? '' : 'Najprv sa prihlás'}
        >
          Aktivita
        </button>
      </div>
      {scope === 'feed' ? (
        <section className="card">
          <ul className="feed">
            {feed === null && <li className="muted">Načítavam…</li>}
            {feed?.length === 0 && <li className="muted">Ľudia, ktorých sleduješ, zatiaľ nič nepridali. Nájdi kamarátov nižšie.</li>}
            {feed?.map((f, i) => {
              const p = data?.byId.get(f.place_id)
              if (!p) return null
              const c = data!.catById.get(p.cat)
              return (
                <li key={i}>
                  <span className="avatar sm" aria-hidden>
                    {(f.display_name || f.username).slice(0, 1).toUpperCase()}
                  </span>
                  <span className="f-text">
                    <Link to={`/u/${f.username}`}>
                      <strong>{f.display_name || f.username}</strong>
                    </Link>{' '}
                    {f.verified ? 'bol(a) na mieste 📍' : 'navštívil(a)'}{' '}
                    <Link to={`/miesto/${p.slug}`}>
                      {c?.icon} {p.name}
                    </Link>
                    {f.visited_on && <span className="muted small"> · {fmtDate(f.visited_on)}</span>}
                  </span>
                  <span className="f-when">{ago(f.created_at)}</span>
                </li>
              )
            })}
          </ul>
        </section>
      ) : (
      <>
      <div className="board-filters">
        <select value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Kategória">
          <option value="">Všetky kategórie</option>
          {data?.categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.icon} {c.name}
            </option>
          ))}
        </select>
        <select value={region} onChange={(e) => setRegion(Number(e.target.value))} aria-label="Kraj">
          <option value={0}>Celé Slovensko</option>
          {data?.regions.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>
      </div>
      <ol className="board card">
        {rows === null && <li className="muted">Načítavam…</li>}
        {rows?.length === 0 && <li className="muted">{scope === 'following' ? 'Zatiaľ nikoho nesleduješ. Nájdi ľudí nižšie.' : 'Zatiaľ prázdne.'}</li>}
        {rows?.map((r, i) => (
          <li key={r.user_id} className={r.is_me ? 'me' : ''}>
            <span className="rank">{i + 1}.</span>
            <Link to={`/u/${r.username}`} className="who">
              {r.display_name || r.username}
              {r.display_name && <span className="muted small"> @{r.username}</span>}
            </Link>
            <span className="num">
              <strong>{r.main_count}</strong>
              <small className="muted"> / {total}</small>
              {r.verified_count > 0 && <small className="muted" title="Overené polohou"> · 📍{r.verified_count}</small>}
            </span>
          </li>
        ))}
      </ol>
      </>
      )}
      <section className="card form">
        <h2>Nájsť kamarátov</h2>
        <input type="search" placeholder="Meno alebo používateľské meno" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Hľadať ľudí" />
        <ul className="found">
          {found.map((u) => (
            <li key={u.username}>
              <Link to={`/u/${u.username}`}>
                {u.display_name || u.username} <span className="muted small">@{u.username}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
