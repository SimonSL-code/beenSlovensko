import { useEffect, useState } from 'react'
import { loadRegionsGeo, type AppData } from '../lib/data'
import { progressColor, regionProgress, regionShapes, shapePath, SK_H, SK_W, type RegionShape } from '../lib/geo'

const W = 600
const H = Math.round((W * SK_H) / SK_W)

/** Mini mapa Slovenska s krajmi vyfarbenými podľa pokroku (ako kontinenty v Been). */
export function RegionMap({ data, visited }: { data: AppData; visited: Set<number> }) {
  const [shapes, setShapes] = useState<RegionShape[] | null>(null)
  useEffect(() => {
    loadRegionsGeo()
      .then((g) => setShapes(regionShapes(g, W)))
      .catch(() => setShapes([]))
  }, [])
  if (!shapes) return <div className="region-map loading" style={{ aspectRatio: `${W} / ${H}` }} />
  if (!shapes.length) return null
  const prog = regionProgress(data, visited)
  return (
    <svg className="region-map" viewBox={`-6 -6 ${W + 12} ${H + 12}`} role="img" aria-label="Pokrok podľa krajov">
      {shapes.map((s) => {
        const p = prog.get(s.id)
        return (
          <path key={s.id} d={shapePath(s)} fill={progressColor(p?.pct ?? 0)} stroke="#fffdf8" strokeWidth={2.5} strokeLinejoin="round">
            <title>{`${s.name}: ${p?.pct ?? 0} % (${p?.done ?? 0}/${p?.total ?? 0})`}</title>
          </path>
        )
      })}
      {shapes.map((s) => {
        const p = prog.get(s.id)
        const dark = (p?.pct ?? 0) >= 60
        return (
          <text key={'t' + s.id} x={s.label[0]} y={s.label[1]} textAnchor="middle" dominantBaseline="middle" className={'rm-label' + (dark ? ' dark' : '')}>
            {p?.pct ?? 0} %
          </text>
        )
      })}
    </svg>
  )
}
