import { useEffect, useState } from 'react'
import { loadRegionsGeo, type AppData } from '../lib/data'
import { regionProgress, regionShapes, shapePath, SK_H, SK_W, type RegionShape } from '../lib/geo'
import { PRINT_FILL, PRINT_INK, PRINT_LEGEND, printLevel, printTile } from '../lib/ornament'
import { resolvedTheme } from '../lib/theme'

const W = 600
const H = Math.round((W * SK_H) / SK_W)

export function useRegionShapes(width: number) {
  const [shapes, setShapes] = useState<RegionShape[] | null>(null)
  useEffect(() => {
    let alive = true
    loadRegionsGeo()
      .then((g) => alive && setShapes(regionShapes(g, width)))
      .catch(() => alive && setShapes([]))
    return () => {
      alive = false
    }
  }, [width])
  return shapes
}

/** Kraje potlačené modrotlačou: čím viac miest máš, tým bohatší vzor. */
export function RegionMap({ data, visited }: { data: AppData; visited: Set<number> }) {
  const shapes = useRegionShapes(W)
  const [theme, setTheme] = useState(resolvedTheme)
  useEffect(() => {
    const h = (e: Event) => setTheme((e as CustomEvent<'light' | 'dark'>).detail)
    window.addEventListener('bs-theme', h)
    return () => window.removeEventListener('bs-theme', h)
  }, [])
  if (!shapes) return <div style={{ aspectRatio: `${W + 12} / ${H + 12}` }} />
  if (!shapes.length) return null
  const prog = regionProgress(data, visited)
  const fill = PRINT_FILL[theme]
  const label = shapes.map((s) => `${s.name} ${prog.get(s.id)?.pct ?? 0} %`).join(', ')
  return (
    <div>
      <svg className="region-map" viewBox={`-6 -6 ${W + 12} ${H + 12}`} role="img" aria-label={`Pokrok podľa krajov: ${label}`}>
        <defs>
          {[1, 2, 3, 4].map((l) => {
            const t = printTile(l)
            return (
              <pattern key={l} id={`print-${l}`} width={t.size} height={t.size} patternUnits="userSpaceOnUse">
                <path d={t.d} fill={PRINT_INK[theme]} />
              </pattern>
            )
          })}
        </defs>
        {shapes.map((s) => {
          const p = prog.get(s.id)
          const l = printLevel(p?.pct ?? 0)
          const d = shapePath(s)
          return (
            <g key={s.id}>
              <title>{`${s.name}: ${p?.done ?? 0} z ${p?.total ?? 0}`}</title>
              <path d={d} fill={fill[l]} strokeWidth={3} strokeLinejoin="round" />
              {l > 0 && <path d={d} fill={`url(#print-${l})`} strokeWidth={3} strokeLinejoin="round" />}
            </g>
          )
        })}
      </svg>
      <ul className="rm-legend" aria-hidden="true">
        {PRINT_LEGEND.map((t, i) => (
          <li key={t}>
            <i style={{ background: fill[i + 1] }} />
            {t}
          </li>
        ))}
      </ul>
    </div>
  )
}
