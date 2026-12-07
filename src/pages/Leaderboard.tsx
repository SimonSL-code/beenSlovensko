import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useStore } from '../lib/store'
import { sb } from '../lib/supabase'

type Row = { user_id: string; username: string; display_name: string | null; main_count: number; total_count: number; is_me: boolean }

export function Leaderboard() {
  const { session, data } = useStore()
  const [scope, setScope] = useState<'all' | 'following'>('all')
  const [rows, setRows] = useState<Row[] | null>(null)
  const [q, setQ] = useState('')
  const [found, setFound] = useState<{ username: string; display_name: string | null }[]>([])
  const total = data?.places.filter((p) => p.tier === 'main').length ?? 0

  useEffect(() => {
    setRows(null)
    sb.rpc('leaderboard', { p_scope: scope, p_limit: 100 }).then(({ data }) => setRows((data as Row[]) ?? []))
  }, [scope, session])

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
            </span>
          </li>
        ))}
      </ol>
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
