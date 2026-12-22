import { useEffect, useState, type ReactNode } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { useStore } from '../lib/store'
import { resolvedTheme, setThemePref } from '../lib/theme'
import { Celebrate, JustAdded } from './Celebrate'
import { Icon, type UiIcon } from './Icon'
import { Medal } from './Print'
import { Welcome, welcomeSeen } from './Welcome'

const NAV: { to: string; label: string; icon: UiIcon; end?: boolean }[] = [
  { to: '/', label: 'Mapa', icon: 'map', end: true },
  { to: '/pokrok', label: 'Pokrok', icon: 'bars' },
  { to: '/rebricek', label: 'Rebríček', icon: 'cup' },
  { to: '/ucet', label: 'Účet', icon: 'user' },
]

function ThemeButton() {
  const [t, setT] = useState(() => resolvedTheme())
  useEffect(() => {
    const h = (e: Event) => setT((e as CustomEvent<'light' | 'dark'>).detail)
    window.addEventListener('bs-theme', h)
    return () => window.removeEventListener('bs-theme', h)
  }, [])
  const next = t === 'dark' ? 'light' : 'dark'
  const label = next === 'dark' ? 'Zapnúť tmavý režim' : 'Zapnúť svetlý režim'
  return (
    <button className="icon-btn" onClick={() => setThemePref(next)} aria-label={label} title={label}>
      <Icon name={t === 'dark' ? 'sun' : 'moon'} />
    </button>
  )
}

export function Shell({ children }: { children: ReactNode }) {
  const { data, visits, wishlist, session, toastMsg, dataError } = useStore()
  const { pathname } = useLocation()
  const [welcome, setWelcome] = useState(() => !welcomeSeen())
  const fresh = welcome && pathname === '/' && !!data && !session && !visits.size && !wishlist.size
  const links = NAV.map((n) => (
    <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => (isActive || (n.to === '/' && pathname.startsWith('/miesto')) || (n.to === '/pokrok' && pathname.startsWith('/rok')) ? 'active' : '')}>
      <Icon name={n.icon} size={24} />
      {n.label}
    </NavLink>
  ))
  return (
    <div className="shell">
      <header className="rail">
        <NavLink to="/" className="brand" aria-label="Been Slovensko, mapa">
          Been
        </NavLink>
        <nav aria-label="Hlavná navigácia">{links}</nav>
        <ThemeButton />
      </header>
      <main className="main">
        {data ? (
          children
        ) : dataError ? (
          <div className="loading">
            <div className="empty">
              <strong>Mapa sa nenačítala</strong>
              <span>Skontroluj pripojenie a skús to znova.</span>
              <button className="btn btn-primary" onClick={() => location.reload()}>
                Skúsiť znova
              </button>
            </div>
          </div>
        ) : (
          <div className="loading">
            <Medal cat="hrady" size={150} animate />
            Načítavam miesta…
          </div>
        )}
      </main>
      <nav className="bottomnav" aria-label="Hlavná navigácia">
        {links}
      </nav>
      {fresh && <Welcome onDone={() => setWelcome(false)} />}
      <JustAdded />
      <Celebrate />
      {toastMsg && (
        <div className="toast" role="status">
          <span>{toastMsg.msg}</span>
          {toastMsg.action && <button onClick={toastMsg.action.run}>{toastMsg.action.label}</button>}
        </div>
      )}
    </div>
  )
}
