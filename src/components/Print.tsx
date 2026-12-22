import { useMemo } from 'react'
import { bandTile, bandTileWidth, medalLayers } from '../lib/ornament'
import { CatIcon } from './Icon'

/** Pás modrotlače na celú šírku rodiča. Farbu berie z `color`. */
export function Band({ height = 56 }: { height?: number }) {
  const w = bandTileWidth(height)
  const d = useMemo(() => bandTile(height), [height])
  const id = `band-${height}`
  return (
    <svg className="band" width="100%" height={height} aria-hidden="true">
      <defs>
        <pattern id={id} width={w} height={height} patternUnits="userSpaceOnUse">
          <path d={d} fill="currentColor" />
        </pattern>
      </defs>
      <rect width="100%" height={height} fill={`url(#${id})`} />
    </svg>
  )
}

/** Odtlačok: medailón s piktogramom. Pri `animate` sa vrstvy otlačia postupne. */
export function Medal({ cat, size = 260, animate = false, label }: { cat: string; size?: number; animate?: boolean; label?: string }) {
  const layers = useMemo(() => medalLayers(280), [])
  return (
    <span className={'medal-print' + (animate ? ' animate' : '')} style={{ width: size, height: size }} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <svg viewBox="-2 -2 284 284" width={size} height={size} aria-hidden="true">
        <circle className="m-core" cx="140" cy="140" r="61.6" fill="currentColor" />
        {layers.map((d, i) => (
          <path key={i} className={`m-layer m-${i}`} d={d} fill="currentColor" />
        ))}
      </svg>
      <span className="m-icon">
        <CatIcon cat={cat} size={Math.round(size * 0.28)} />
      </span>
    </span>
  )
}
