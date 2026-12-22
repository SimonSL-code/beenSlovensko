import { useState } from 'react'
import { plural } from '../lib/data'
import { useDialog } from '../lib/hooks'
import { useStore } from '../lib/store'
import { CatIcon } from './Icon'
import { Medal } from './Print'

const KEY = 'bs-welcome'
const START = ['bratislava-stare-mesto', 'spissky-hrad', 'bojnicky-zamok', 'strbske-pleso-1', 'kosice', 'banska-stiavnica', 'trenciansky-hrad', 'oravsky-hrad', 'hrad-devin', 'kupele-piestany', 'dobsinska-ladova-jaskyna', 'vlkolinec']

export const welcomeSeen = () => {
  try {
    return localStorage.getItem(KEY) === '1'
  } catch {
    return true
  }
}

/** Prvé otvorenie: dvanásť miest, ktoré pozná skoro každý. Po pár ťuknutiach už mapa nie je prázdna. */
export function Welcome({ onDone }: { onDone: () => void }) {
  const { data, importVisits } = useStore()
  const [on, setOn] = useState<Set<number>>(new Set())
  const finish = () => {
    localStorage.setItem(KEY, '1')
    if (on.size) void importVisits([...on].map((id) => ({ id, date: null })))
    onDone()
  }
  const box = useDialog(finish)
  if (!data) return null
  const places = START.map((s) => data.bySlug.get(s)).filter((p) => !!p)
  const total = data.places.filter((p) => p.tier === 'main').length
  const toggle = (id: number) => {
    const next = new Set(on)
    if (!next.delete(id)) next.add(id)
    setOn(next)
  }
  return (
    <div ref={box} className="fest welcome" role="dialog" aria-modal="true" aria-labelledby="w-title" tabIndex={-1}>
      <div className="fest-body">
        <Medal cat="hrady" size={132} animate />
        <h1 id="w-title" tabIndex={-1} data-autofocus>
          Kde všade na Slovensku si už bol?
        </h1>
        <p className="lead">Ťukni na miesta, ktoré máš za sebou. Ďalších {total - places.length} nájdeš na mape.</p>
        <div className="welcome-grid">
          {places.map((p) => (
            <button key={p.id} className={on.has(p.id) ? 'on' : ''} aria-pressed={on.has(p.id)} onClick={() => toggle(p.id)}>
              <CatIcon cat={p.cat} size={32} />
              {p.name.replace(' – Staré Mesto', '').replace(/^Kúpele /, '').replace(' ľadová jaskyňa', ' jaskyňa')}
            </button>
          ))}
        </div>
        <div className="fest-foot">
          <button className="btn btn-big btn-paper" onClick={finish}>
            {on.size ? `Mám ${on.size} ${plural(on.size, ['miesto', 'miesta', 'miest'])}, ukáž mapu` : 'Pozrieť mapu'}
          </button>
        </div>
      </div>
    </div>
  )
}
