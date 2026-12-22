import { useState } from 'react'
import { Link } from 'react-router-dom'
import { computeBadges } from '../lib/badges'
import { MILESTONES, pct, plural, type AppData } from '../lib/data'
import { regionProgress } from '../lib/geo'
import { badgeCat, catShort, challengeCat } from '../lib/labels'
import type { Visits } from '../lib/store'
import { CatDot, CatIcon, Icon } from './Icon'
import { Medal } from './Print'
import { RegionMap } from './RegionMap'

export function Bar({ value, max, label }: { value: number; max: number; label?: string }) {
  return (
    <div className="bar" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={value}>
      <div className="bar-fill" style={{ width: `${pct(value, max)}%` }} />
    </div>
  )
}

export function ProgressView({ data, visits, own }: { data: AppData; visits: Visits; own: boolean }) {
  const [open, setOpen] = useState<string | null>(null)
  const [allBadges, setAllBadges] = useState(false)
  const visited = new Set(visits.keys())
  const badges = computeBadges(data, visits).sort((a, b) => Number(b.got) - Number(a.got) || b.cur / b.target - a.cur / a.target)
  const got = badges.filter((b) => b.got).length
  const main = data.places.filter((p) => p.tier === 'main')
  const done = main.filter((p) => visited.has(p.id)).length
  const bonus = visited.size - done
  const miles = MILESTONES.filter((m) => m <= main.length)
  const next = miles.find((m) => m > done)
  const left = next ? next - done : 0
  // na úzkom displeji sa zmestí sedem míľnikov; keď sú prvé splnené, posunú sa
  const from = Math.max(0, Math.min(miles.length - 7, miles.findIndex((m) => m > done) - 4))
  const prog = regionProgress(data, visited)
  const regions = data.regions.map((r) => ({ r, ...prog.get(r.id)! })).sort((a, b) => b.pct - a.pct || a.r.name.localeCompare(b.r.name, 'sk'))

  return (
    <div className="progress">
      <section className="card score wide">
        <RegionMap data={data} visited={visited} />
        <div className="score-num">
          <b>{done}</b>
          <span>
            <strong>
              z {main.length} miest, {pct(done, main.length)} %
            </strong>
            {next ? `Do ${next} ${plural(left, ['chýba jedno', `chýbajú ${left}`, `chýba ${left}`])}` : 'Všetky známe miesta sú hotové'}
            {bonus > 0 && (
              <>
                <br />a {bonus} {plural(bonus, ['bonusové', 'bonusové', 'bonusových'])}
              </>
            )}
          </span>
        </div>
        <ol className="miles" aria-label="Míľniky">
          {miles.slice(from).map((m) => (
            <li key={m} className={done >= m ? 'got' : m === next ? 'next' : ''} title={done >= m ? 'Získané' : `Chýba ${m - done}`}>
              {m}
              {done >= m && <span className="sr">, získané</span>}
            </li>
          ))}
        </ol>
      </section>

      <section className="card">
        <h2>Kategórie</h2>
        <ul className="cat-rings">
          {data.categories.map((c) => {
            const all = main.filter((p) => p.cat === c.id)
            if (!all.length) return null
            const d = all.filter((p) => visited.has(p.id)).length
            return (
              <li key={c.id}>
                <div>
                  <span className={'ring' + (d === all.length ? ' done' : '')} style={{ ['--p' as string]: pct(d, all.length) }}>
                    <span>
                      <CatIcon cat={c.id} size={29} />
                    </span>
                  </span>
                  <strong>{catShort(c)}</strong>
                  <span className="muted num">
                    {d} z {all.length}
                  </span>
                </div>
              </li>
            )
          })}
        </ul>
      </section>

      <section className="card">
        <h2>Kraje</h2>
        <ul className="rows">
          {regions.map(({ r, done: d, total, pct: p }) => (
            <li key={r.id}>
              <div className="row-head">
                <span>{r.name}</span>
                <span className="num">
                  {p} %{' '}
                  <span className="muted small">
                    {d} z {total}
                  </span>
                </span>
              </div>
              <Bar value={d} max={total} label={r.name} />
            </li>
          ))}
        </ul>
      </section>

      <section className="card">
        <h2>Výzvy</h2>
        <ul className="challenges">
          {data.challenges.map((ch) => {
            const d = ch.places.filter((id) => visited.has(id)).length
            const full = d === ch.places.length && d > 0
            const isOpen = open === ch.id
            return (
              <li key={ch.id}>
                <button className="challenge-head" onClick={() => setOpen(isOpen ? null : ch.id)} aria-expanded={isOpen}>
                  <CatDot cat={challengeCat(ch.id)} on={full} />
                  <span className="ch-text">
                    <span className="row-head">
                      <strong>{ch.name}</strong>
                      <span className="num muted small">{full ? 'hotovo' : `${d} z ${ch.places.length}`}</span>
                    </span>
                    <Bar value={d} max={ch.places.length} label={ch.name} />
                  </span>
                  <Icon name="down" size={20} />
                </button>
                {isOpen && (
                  <>
                    {ch.description && <p className="muted small" style={{ padding: '4px 0 6px 58px' }}>{ch.description}</p>}
                    <ul className="ch-list">
                      {ch.places
                        .map((id) => data.byId.get(id))
                        .filter((p) => !!p)
                        .sort((a, b) => Number(visited.has(b.id)) - Number(visited.has(a.id)) || a.name.localeCompare(b.name, 'sk'))
                        .map((p) => (
                          <li key={p.id} className={visited.has(p.id) ? 'visited' : ''}>
                            <Icon name={visited.has(p.id) ? 'check' : 'plus'} size={17} width={visited.has(p.id) ? 3 : 1.6} />
                            {own ? <Link to={`/miesto/${p.slug}`}>{p.name}</Link> : p.name}
                          </li>
                        ))}
                    </ul>
                  </>
                )}
              </li>
            )
          })}
        </ul>
      </section>

      <section className="card">
        <h2>
          Odznaky{' '}
          <small>
            {got} z {badges.length}
          </small>
        </h2>
        <ul className="medals">
          {badges.slice(0, allBadges ? undefined : 6).map((b) => (
            <li key={b.id} className={b.got ? 'got' : ''}>
              <Medal cat={badgeCat(b.id)} size={84} />
              <strong>{b.name}</strong>
              <small>
                {b.desc}
                {!b.got && `, máš ${b.cur} z ${b.target}`}
              </small>
            </li>
          ))}
        </ul>
        <button className="link-btn" style={{ marginTop: 10 }} onClick={() => setAllBadges(!allBadges)}>
          {allBadges ? 'Ukázať menej' : `Ukázať všetkých ${badges.length}`}
        </button>
      </section>
    </div>
  )
}
