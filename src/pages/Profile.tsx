import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Compare } from '../components/Compare'
import { ProgressView } from '../components/Progress'
import { plural } from '../lib/data'
import { useStore } from '../lib/store'
import { sb } from '../lib/supabase'

type PP = {
  id: string
  username: string
  display_name: string | null
  is_public: boolean
  followers: number
  following: number
  i_follow: boolean
  visits: [number, string | null, boolean?][]
}

export function Profile() {
  const { username = '' } = useParams()
  const { data, session, toast, visits } = useStore()
  const [p, setP] = useState<PP | null | undefined>(undefined)

  const load = useCallback(() => {
    sb.rpc('public_profile', { p_username: username }).then(({ data }) => setP((data as PP) ?? null))
  }, [username])
  useEffect(load, [load, session])

  if (!data || p === undefined) return <div className="loading">Načítavam profil…</div>
  if (p === null)
    return (
      <div className="page narrow">
        <h1>Profil sa nenašiel</h1>
        <p>Používateľ @{username} neexistuje alebo má súkromný profil.</p>
        <Link className="btn btn-soft" to="/rebricek">
          Späť na rebríček
        </Link>
      </div>
    )

  const me = session?.user.id === p.id
  const follow = async () => {
    if (!session) return toast('Na sledovanie sa prihlás')
    const q = p.i_follow
      ? sb.from('follows').delete().eq('follower_id', session.user.id).eq('followee_id', p.id)
      : sb.from('follows').insert({ follower_id: session.user.id, followee_id: p.id })
    const { error } = await q
    if (error) toast('Nepodarilo sa')
    else load()
  }

  return (
    <div className="page">
      <header className="profile-head">
        <div className="avatar" aria-hidden>
          {(p.display_name || p.username).slice(0, 1).toUpperCase()}
        </div>
        <div>
          <h1>{p.display_name || p.username}</h1>
          <p className="muted">
            @{p.username}, {p.followers} {plural(p.followers, ['sledujúci', 'sledujúci', 'sledujúcich'])}, sleduje {p.following}
          </p>
        </div>
        {!me && (
          <button className={'btn btn-small ' + (p.i_follow ? 'btn-ghost' : 'btn-primary')} onClick={follow}>
            {p.i_follow ? 'Sledujem' : 'Sledovať'}
          </button>
        )}
        {me && (
          <Link className="btn btn-small btn-ghost" to="/ucet">
            Upraviť profil
          </Link>
        )}
      </header>
      {!me && <Compare data={data} mine={new Set(visits.keys())} theirs={new Set(p.visits.map((v) => v[0]))} name={p.display_name || p.username} />}
      <ProgressView data={data} visits={new Map(p.visits.map(([id, date, verified]) => [id, { date, verified: !!verified }]))} own={me} />
    </div>
  )
}
