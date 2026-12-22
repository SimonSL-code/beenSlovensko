import { useEffect, useRef } from 'react'
import { computeBadges } from '../lib/badges'
import { MILESTONES, plural } from '../lib/data'
import { useDialog } from '../lib/hooks'
import { badgeCat, challengeCat } from '../lib/labels'
import { useStore } from '../lib/store'
import { CatDot, Icon } from './Icon'
import { Medal } from './Print'
import { WhenPicker } from './WhenPicker'

/** Oslava po odškrtnutí: odtlačok miesta, čo sa odomklo a kedy to bolo. */
export function Celebrate() {
  const { celebration: c, data, visits, endCelebration } = useStore()
  if (!c || !data || !visits.has(c.placeId)) return null
  return <Fest key={c.placeId} onClose={endCelebration} />
}

function Fest({ onClose }: { onClose: () => void }) {
  const { celebration, data, visits, toast } = useStore()
  const c = celebration!
  const box = useDialog(onClose)
  const p = data!.byId.get(c.placeId)!
  const total = data!.places.filter((x) => x.tier === 'main').length
  const next = MILESTONES.find((m) => m > c.count && m <= total)
  const left = next ? next - c.count : 0
  const badges = computeBadges(data!, visits).filter((b) => c.badges.includes(b.id))
  const challenges = data!.challenges.filter((x) => c.challenges.includes(x.id))
  const verified = visits.get(p.id)?.verified

  useEffect(() => {
    navigator.vibrate?.(c.milestone ? [20, 60, 40] : 20)
  }, [c])

  const share = async () => {
    const text = c.milestone ? `Mám ${c.milestone} miest na Slovensku. Posledné: ${p.name}.` : `${p.name} je môj. Na Slovensku mám ${c.count} z ${total} miest.`
    const url = `${location.origin}/miesto/${p.slug}`
    try {
      if (navigator.share) await navigator.share({ text, url })
      else {
        await navigator.clipboard.writeText(`${text} ${url}`)
        toast('Text je skopírovaný')
      }
    } catch {
      /* zrušené */
    }
  }

  return (
    <div ref={box} className="fest" role="dialog" aria-modal="true" aria-labelledby="fest-title" tabIndex={-1}>
      <button className="icon-btn" onClick={onClose} aria-label="Zavrieť">
        <Icon name="close" />
      </button>
      <div className="fest-body">
        <Medal cat={p.cat} size={Math.round(Math.min(264, window.innerHeight * 0.31))} animate />
        <h1 id="fest-title" tabIndex={-1} data-autofocus>
          {c.milestone ? `Máš ${c.milestone} miest!` : p.name}
        </h1>
        <p className="lead">
          {c.milestone ? (
            `Posledné do zbierky: ${p.name}`
          ) : p.tier === 'bonus' ? (
            'Bonusové miesto máš v zbierke'
          ) : (
            <>
              {c.count}. miesto z {total}
              {next && (
                <>
                  <br />
                  Do {next} {plural(left, ['ti chýba jedno', `ti chýbajú ${left}`, `ti chýba ${left}`])}
                </>
              )}
            </>
          )}
        </p>
        {(badges.length > 0 || challenges.length > 0) && (
          <ul className="wins">
            {challenges.map((x) => (
              <li key={x.id}>
                <CatDot cat={challengeCat(x.id)} />
                <span>
                  <strong>{x.name}</strong>
                  <span className="sub">Výzva dokončená</span>
                </span>
              </li>
            ))}
            {badges.map((b) => (
              <li key={b.id}>
                <CatDot cat={badgeCat(b.id)} />
                <span>
                  <strong>{b.name}</strong>
                  <span className="sub">Nový odznak: {b.desc.charAt(0).toLowerCase() + b.desc.slice(1)}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
        {!verified && (
          <>
            <h2>Kedy si tu bol?</h2>
            <WhenPicker placeId={p.id} />
          </>
        )}
        <div className="fest-foot">
          <button className="btn btn-big btn-outline" onClick={share}>
            <Icon name="share" size={20} />
            Zdieľať
          </button>
          <button className="btn btn-big btn-paper" onClick={onClose}>
            Hotovo
          </button>
        </div>
      </div>
    </div>
  )
}

/** Malý pás po odškrtnutí zo zoznamu – nepreruší odškrtávanie ďalších miest. */
export function JustAdded() {
  const { justAdded, clearJustAdded, data, visits } = useStore()
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (justAdded === null) return
    let t = window.setTimeout(clearJustAdded, 6000)
    // kým má človek na páse prst, myš alebo fokus, nezmizne mu
    const el = box.current
    const hold = () => window.clearTimeout(t)
    const go = () => {
      window.clearTimeout(t)
      t = window.setTimeout(clearJustAdded, 4000)
    }
    el?.addEventListener('pointerenter', hold)
    el?.addEventListener('pointerleave', go)
    el?.addEventListener('focusin', hold)
    el?.addEventListener('focusout', go)
    return () => {
      window.clearTimeout(t)
      el?.removeEventListener('pointerenter', hold)
      el?.removeEventListener('pointerleave', go)
      el?.removeEventListener('focusin', hold)
      el?.removeEventListener('focusout', go)
    }
  }, [justAdded, clearJustAdded])
  const p = justAdded !== null ? data?.byId.get(justAdded) : null
  if (!p || !visits.has(p.id)) return null
  const count = data!.places.filter((x) => x.tier === 'main' && visits.has(x.id)).length
  return (
    <div className="added" ref={box} key={p.id}>
      <div className="added-top">
        <CatDot cat={p.cat} />
        <div role="status">
          <strong>{p.name}</strong>
          <span className="sub">{p.tier === 'main' ? `${count}. miesto. Kedy si tu bol?` : 'Bonusové miesto. Kedy si tu bol?'}</span>
        </div>
        <button className="icon-btn" onClick={clearJustAdded} aria-label="Zavrieť">
          <Icon name="close" size={18} />
        </button>
      </div>
      <WhenPicker placeId={p.id} compact onPicked={() => window.setTimeout(clearJustAdded, 700)} />
    </div>
  )
}
