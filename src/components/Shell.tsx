import { useEffect, useState, type ReactNode } from 'react'
import { NavLink } from 'react-router-dom'
import { useStore } from '../lib/store'
import { resolvedTheme, setThemePref } from '../lib/theme'

type BIPEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }

function InstallHint() {
  const [evt, setEvt] = useState<BIPEvent | null>(null)
  const [hidden, setHidden] = useState(() => localStorage.getItem('bs-install-hide') === '1')
  const isStandalone = typeof window !== 'undefined' && window.matchMedia('(display-mode: standalone)').matches
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent)
  useEffect(() => {
    const h = (e: Event) => {
      e.preventDefault()
      setEvt(e as BIPEvent)
    }
    window.addEventListener('beforeinstallprompt', h)
    return () => window.removeEventListener('beforeinstallprompt', h)
  }, [])
  if (hidden || isStandalone || (!evt && !isIOS)) return null
  const close = () => {
    localStorage.setItem('bs-install-hide', '1')
    setHidden(true)
  }
  return (
    <div className="install">
      <span>📲 {evt ? 'Pridaj si Been Slovensko na plochu.' : 'Na iPhone: Zdieľať → Pridať na plochu.'}</span>
      {evt && (
        <button
          className="btn btn-small btn-primary"
          onClick={async () => {
            await evt.prompt()
            setEvt(null)
            close()
          }}
        >
          Inštalovať
        </button>
      )}
      <button className="icon-btn" onClick={close} aria-label="Skryť">
        ✕
      </button>
    </div>
  )
}

function ThemeButton() {
  const [t, setT] = useState(() => resolvedTheme())
  useEffect(() => {
    const h = (e: Event) => setT((e as CustomEvent<'light' | 'dark'>).detail)
    window.addEventListener('bs-theme', h)
    return () => window.removeEventListener('bs-theme', h)
  }, [])
  const next = t === 'dark' ? 'light' : 'dark'
  return (
    <button className="theme-btn" onClick={() => setThemePref(next)} aria-label={next === 'dark' ? 'Zapnúť tmavý režim' : 'Zapnúť svetlý režim'} title={next === 'dark' ? 'Tmavý režim' : 'Svetlý režim'}>
      {t === 'dark' ? '☀️' : '🌙'}
    </button>
  )
}

const NAV = [
  { to: '/', label: 'Mapa', icon: '🗺️', end: true },
  { to: '/pokrok', label: 'Pokrok', icon: '📊' },
  { to: '/rebricek', label: 'Rebríček', icon: '🏆' },
  { to: '/ucet', label: 'Účet', icon: '👤' },
]

export function Shell({ children }: { children: ReactNode }) {
  const { data, visits, session, profile, toastMsg, dataError } = useStore()
  const total = data?.places.filter((p) => p.tier === 'main').length ?? 0
  const done = data ? data.places.filter((p) => p.tier === 'main' && visits.has(p.id)).length : 0
  return (
    <div className="shell">
      <header className="topbar">
        <NavLink to="/" className="brand">
          <img src="/icon.svg" alt="" width={30} height={30} />
          <span>
            Been <b>Slovensko</b>
          </span>
        </NavLink>
        <nav className="topnav" aria-label="Hlavná navigácia">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end}>
              {n.to === '/ucet' && session ? profile?.username ?? 'Účet' : n.label}
            </NavLink>
          ))}
        </nav>
        <ThemeButton />
        <div className="top-count" title="Navštívené zo zoznamu známych miest">
          <strong>{done}</strong>/{total}
        </div>
      </header>
      <InstallHint />
      <main className="main">
        {dataError && !data ? (
          <div className="page">
            <p className="error">Nepodarilo sa načítať dáta: {dataError}</p>
          </div>
        ) : !data ? (
          <div className="loading">Načítavam zaujímavosti…</div>
        ) : (
          children
        )}
      </main>
      <nav className="bottomnav" aria-label="Navigácia">
        {NAV.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.end}>
            <span aria-hidden>{n.icon}</span>
            <span>{n.label}</span>
          </NavLink>
        ))}
      </nav>
      {toastMsg && (
        <div className="toast" role="status">
          {toastMsg}
        </div>
      )}
    </div>
  )
}
