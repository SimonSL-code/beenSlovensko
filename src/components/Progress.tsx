import { useState } from 'react'
import { Link } from 'react-router-dom'
import { computeBadges } from '../lib/badges'
import { MILESTONES, pct, type AppData } from '../lib/data'
import type { Visits } from '../lib/store'
import { RegionMap } from './RegionMap'

export function Bar({ value, max, color }: { value: number; max: number; color?: string }) {
  return (
    <div className="bar" role="progressbar" aria-valuemin={0} aria-valuemax={max} aria-valuenow={value}>
      <div className="bar-fill" style={{ width: `${pct(value, max)}%`, background: color }} />
    </div>
  )
}

export function ProgressView({ data, visits, own }: { data: AppData; visits: Visits; own: boolean }) {
  const [open, setOpen] = useState<string | null>(null)
  const [allBadges, setAllBadges] = useState(false)
  const visited = new Set(visits.keys())
  const badges = computeBadges(data, visits)
  const gotBadges = badges.filter((b) => b.got).length
  const main = data.places.filter((p) => p.tier === 'main')
  const doneMain = main.filter((p) => visited.has(p.id)).length
  const doneBonus = data.places.filter((p) => p.tier === 'bonus' && visited.has(p.id)).length
  const nextMilestone = MILESTONES.find((m) => m > doneMain)

  return (
    <div className="progress">
      <section className="hero-stat card">
        <div className="ring" style={{ ['--p' as string]: pct(doneMain, main.length) }}>
          <span>{pct(doneMain, main.length)} %</span>
        </div>
        <div>
          <div className="big">
            {doneMain} <small>/ {main.length}</small>
          </div>
          <div className="muted">zaujímavostí Slovenska{doneBonus ? ` · +${doneBonus} bonusových` : ''}</div>
          {nextMilestone && (
            <div className="muted small">
              Do míľnika {nextMilestone} chýba {nextMilestone - doneMain}
            </div>
          )}
        </div>
      </section>

      <section className="card">
        <h2>Míľniky</h2>
        <div className="badges">
          {MILESTONES.filter((m) => m <= main.length).map((m) => (
            <div key={m} className={'badge' + (doneMain >= m ? ' got' : '')} title={doneMain >= m ? 'Získané' : `Chýba ${m - doneMain}`}>
              <span className="badge-num">{m}</span>
              <span className="badge-lbl">{doneMain >= m ? 'získané' : 'miest'}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="card">
        <h2>
          Odznaky <small className="muted">{gotBadges} / {badges.length}</small>
        </h2>
        <div className="medals">
          {[...badges]
            .sort((a, b) => Number(b.got) - Number(a.got) || b.cur / b.target - a.cur / a.target)
            .slice(0, allBadges ? undefined : 6)
            .map((b) => (
              <div key={b.id} className={'medal' + (b.got ? ' got' : '')} title={b.desc}>
                <div className="m-icon" aria-hidden>
                  {b.icon}
                </div>
                <strong>{b.name}</strong>
                <small>{b.got ? b.desc : `${b.cur} / ${b.target} · ${b.desc}`}</small>
                {!b.got && (
                  <div className="m-bar">
                    <i style={{ width: `${(b.cur / b.target) * 100}%` }} />
                  </div>
                )}
              </div>
            ))}
        </div>
        <button className="link-btn" onClick={() => setAllBadges(!allBadges)}>
          {allBadges ? 'menej' : `zobraziť všetky (${badges.length})`}
        </button>
      </section>

      <section className="card">
        <h2>Podľa kategórie</h2>
        <ul className="rows">
          {data.categories.map((c) => {
            const all = main.filter((p) => p.cat === c.id)
            if (!all.length) return null
            const d = all.filter((p) => visited.has(p.id)).length
            return (
              <li key={c.id}>
                <div className="row-head">
                  <span>
                    {c.icon} {c.name}
                  </span>
                  <span className="num">
                    {d} / {all.length}
                  </span>
                </div>
                <Bar value={d} max={all.length} color={c.color} />
              </li>
            )
          })}
        </ul>
      </section>

      <section className="card">
        <h2>Podľa kraja</h2>
        <RegionMap data={data} visited={visited} />
        <div className="rm-legend">
          <span>0 %</span>
          <i />
          <span>100 %</span>
        </div>
        <ul className="rows">
          {data.regions.map((r) => {
            const all = main.filter((p) => p.region === r.id)
            const d = all.filter((p) => visited.has(p.id)).length
            return (
              <li key={r.id}>
                <div className="row-head">
                  <span>{r.name}</span>
                  <span className="num">
                    {pct(d, all.length)} % <small className="muted">({d}/{all.length})</small>
                  </span>
                </div>
                <Bar value={d} max={all.length} />
              </li>
            )
          })}
        </ul>
      </section>

      <section className="card">
        <h2>Výzvy</h2>
        <ul className="challenges">
          {data.challenges.map((ch) => {
            const d = ch.places.filter((id) => visited.has(id)).length
            const done = d === ch.places.length && ch.places.length > 0
            const isOpen = open === ch.id
            return (
              <li key={ch.id} className={done ? 'done' : ''}>
                <button className="challenge-head" onClick={() => setOpen(isOpen ? null : ch.id)} aria-expanded={isOpen}>
                  <span className="ch-icon" aria-hidden>
                    {ch.icon}
                  </span>
                  <span className="ch-text">
                    <strong>{ch.name}</strong>
                    <span className="muted small">{ch.description}</span>
                  </span>
                  <span className="num">{done ? '🏆' : `${d}/${ch.places.length}`}</span>
                </button>
                <Bar value={d} max={ch.places.length} />
                {isOpen && (
                  <ul className="ch-list">
                    {ch.places
                      .map((id) => data.byId.get(id))
                      .filter((p) => !!p)
                      .sort((a, b) => Number(visited.has(b.id)) - Number(visited.has(a.id)) || a.name.localeCompare(b.name, 'sk'))
                      .map((p) => (
                        <li key={p.id} className={visited.has(p.id) ? 'visited' : ''}>
                          <span aria-hidden>{visited.has(p.id) ? '✓' : '○'}</span>{' '}
                          {own ? <Link to={`/miesto/${p.slug}`}>{p.name}</Link> : p.name}
                        </li>
                      ))}
                  </ul>
                )}
              </li>
            )
          })}
        </ul>
      </section>
    </div>
  )
}
