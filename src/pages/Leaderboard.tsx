import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { CatIcon } from '../components/Icon'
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
  const [failed, setFailed] = useState(false)
  const [q, setQ] = useState('')
  const [found, setFound] = useState<{ username: string; display_name: string | null }[]>([])
  const total = data?.places.filter((p) => p.tier === 'main' && (!cat || p.cat === cat) && (!region || p.region === region)).length ?? 0

  useEffect(() => {
    let alive = true
    const stop = () => {
      alive = false
    }
    if (scope === 'feed') {
      setFeed(null)
      sb.rpc('friends_feed', { p_limit: 60 }).then(({ data, error }) => {
        if (!alive) return
        setFailed(!!error)
        setFeed((data as FeedRow[]) ?? [])
      })
      return stop
    }
    setRows(null)
    sb.rpc('leaderboard', { p_scope: scope, p_limit: 100, p_category: cat || null, p_region: region || null }).then(({ data, error }) => {
      if (!alive) return
      setFailed(!!error)
      setRows((data as Row[]) ?? [])
    })
    return stop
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
      <div className="seg" role="tablist" aria-label="Čo ukázať">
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
            {feed === null && <li className="empty">Načítavam…</li>}
            {feed?.length === 0 && (failed ? <Failed /> : <Nothing title="Zatiaľ ticho" text="Keď niekto, koho sleduješ, pridá návštevu, uvidíš ju tu. Kamarátov nájdeš nižšie." />)}
            {feed?.map((f, i) => {
              const p = data?.byId.get(f.place_id)
              if (!p) return null
              return (
                <li key={i}>
                  <span className="avatar sm" aria-hidden>
                    {(f.display_name || f.username).slice(0, 1).toUpperCase()}
                  </span>
                  <span className="f-text">
                    <Link to={`/u/${f.username}`}>
                      <strong>{f.display_name || f.username}</strong>
                    </Link>{' '}
                    má{' '}
                    <Link to={`/miesto/${p.slug}`}>{p.name}</Link>
                    {f.visited_on && <span className="muted small">, {fmtDate(f.visited_on)}</span>}
                    {f.verified && <span className="muted small">, overené polohou</span>}
                  </span>
                  <CatIcon cat={p.cat} size={24} />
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
              {c.name}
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
        {rows === null && <li className="empty">Načítavam…</li>}
        {rows?.length === 0 &&
          (failed ? (
            <Failed />
          ) : scope === 'following' ? (
            <Nothing title="Zatiaľ nikoho nesleduješ" text="Nájdi kamaráta podľa mena nižšie a na jeho profile zvoľ Sledovať." />
          ) : (
            <Nothing title="Rebríček čaká na prvého" text="Prihlás sa a maj verejný profil, objavíš sa tu aj ty." />
          ))}
        {rows?.map((r, i) => (
          <li key={r.user_id} className={r.is_me ? 'me' : ''}>
            <span className="rank">{i + 1}.</span>
            <Link to={`/u/${r.username}`} className="who">
              {r.display_name || r.username}
              {r.display_name && <span className="muted small">@{r.username}</span>}
            </Link>
            <span className="num">
              <strong>{r.main_count}</strong>
              <small className="muted"> z {total}</small>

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

const Nothing = ({ title, text }: { title: string; text: string }) => (
  <li className="empty">
    <strong>{title}</strong>
    <span>{text}</span>
  </li>
)
const Failed = () => <Nothing title="Nepodarilo sa načítať" text="Skontroluj pripojenie a otvor stránku znova." />
