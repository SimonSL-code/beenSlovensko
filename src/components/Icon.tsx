import { catIcon } from '../lib/catIcons'

// Ikony rozhrania: čiarové, mriežka 24×24.
const UI = {
  map: 'M3 6.5l6-2.5 6 2.5 6-2.5v13.5l-6 2.5-6-2.5-6 2.5zM9 4v13.5M15 6.5V20',
  bars: 'M5 20v-6M12 20V4M19 20V10',
  cup: 'M7 4h10v5a5 5 0 0 1-10 0zM7 5.5H3.8c0 3 1.2 4.7 3.4 5M17 5.5h3.2c0 3-1.2 4.7-3.4 5M12 14v3.5M8 20.5h8',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20.5c.8-4 3.6-6 7.5-6s6.7 2 7.5 6',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4',
  filter: 'M4 7h9M19 7h1M4 17h1M11 17h9M16 9.6a2.6 2.6 0 1 0 0-5.2 2.6 2.6 0 0 0 0 5.2zM8 19.6a2.6 2.6 0 1 0 0-5.2 2.6 2.6 0 0 0 0 5.2z',
  layers: 'M12 3l9 5-9 5-9-5zM3 13l9 5 9-5',
  locate: 'M12 18.5a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM12 2v3M12 19v3M2 12h3M19 12h3M12 12h.01',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  heart: 'M12 20s-7.5-4.6-7.5-10.2A4.2 4.2 0 0 1 12 7.4a4.2 4.2 0 0 1 7.5 2.4C19.5 15.4 12 20 12 20z',
  back: 'M15 5l-7 7 7 7',
  next: 'M9 5l7 7-7 7',
  down: 'M6 9l6 6 6-6',
  close: 'M6 6l12 12M18 6L6 18',
  share: 'M12 15V4M8 7.5L12 3.5l4 4M5 12v7.5h14V12',
  nav: 'M20 4L4 11l7 2.5L13.5 20z',
  web: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3 12h18M12 3c-5 5-5 13 0 18M12 3c5 5 5 13 0 18',
  calendar: 'M4 6h16v14H4zM4 10.5h16M8.5 3.5V7M15.5 3.5V7',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5.5l3.5 2',
  ticket: 'M3 8h18v3a1.5 1.5 0 0 0 0 3v3H3v-3a1.5 1.5 0 0 0 0-3zM14 8.5v8',
  phone: 'M6 3.5l3 .5 1 4-2 1.5a12 12 0 0 0 6.5 6.5l1.5-2 4 1 .5 3c0 1.5-1 2.5-2.5 2.5C10 20.5 3.5 14 3.5 6 3.5 4.5 4.5 3.5 6 3.5z',
  camera: 'M4 7.5h3.5L9 5h6l1.5 2.5H20V19H4zM12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  download: 'M12 4v11M8 11.5l4 4 4-4M5 19.5h14',
  flag: 'M5.5 21V4M5.5 4.5h12l-2.5 4 2.5 4h-12',
  sun: 'M12 16.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9zM12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M5 5l1.7 1.7M17.3 17.3L19 19M5 19l1.7-1.7M17.3 6.7L19 5',
  moon: 'M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z',
  verified: 'M12 21.5s7-6 7-11.5a7 7 0 1 0-14 0c0 5.5 7 11.5 7 11.5zM9 10l2.2 2.2L15 8.4',
  book: 'M5 4h13v16H6.5A1.5 1.5 0 0 1 5 18.5zM5 17h13M9 8h5',
  star: 'M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9L3.5 9.7l5.9-.8z',
  phoneapp: 'M7 2.5h10v19H7zM11 18.5h2',
  edit: 'M4 20l1-4.5L16 4.5l3.5 3.5L8.5 19z',
  undo: 'M8 5L4 9l4 4M4 9h10a5.5 5.5 0 0 1 0 11h-3',
  people: 'M9 11.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 19.5c.6-3.6 3-5.5 6.5-5.5s5.9 1.9 6.5 5.5M16 4.8a3.5 3.5 0 0 1 0 6.4M18.5 14.5c1.7.8 2.7 2.5 3 5',
} as const
export type UiIcon = keyof typeof UI

export function Icon({ name, size = 22, width = 2.1, fill }: { name: UiIcon; size?: number; width?: number; fill?: boolean }) {
  return (
    <svg className="icon" width={size} height={size} viewBox="0 0 24 24" fill={fill ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={UI[name]} />
    </svg>
  )
}

/** Piktogram kategórie. */
export function CatIcon({ cat, size = 24 }: { cat: string; size?: number }) {
  return (
    <svg className="icon" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      {catIcon(cat).map((p, i) =>
        p.w ? (
          <path key={i} d={p.d} fill="none" stroke="currentColor" strokeWidth={p.w} strokeLinecap="round" strokeLinejoin="round" />
        ) : (
          <path key={i} d={p.d} fill="currentColor" fillRule="evenodd" />
        ),
      )}
    </svg>
  )
}

/** Kruh s piktogramom: plný = navštívené, obrys = ešte nie. */
export function CatDot({ cat, on, size = 44 }: { cat: string; on?: boolean; size?: number }) {
  return (
    <span className={'cat-dot' + (on ? ' on' : '')} style={{ width: size, height: size }}>
      <CatIcon cat={cat} size={Math.round(size * 0.57)} />
    </span>
  )
}
