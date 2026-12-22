import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { inject } from '@vercel/analytics'
import { registerSW } from 'virtual:pwa-register'
import { Shell } from './components/Shell'
import './fonts.css'
import './index.css'
import './components/features.css'
import { StoreProvider } from './lib/store'
import { initTheme } from './lib/theme'
import { Home } from './pages/Home'

// mapa je hneď, ostatné stránky sa načítajú, až keď ich niekto otvorí (service worker ich má v zálohe aj offline)
const Account = lazy(() => import('./pages/Account').then((m) => ({ default: m.Account })))
const Leaderboard = lazy(() => import('./pages/Leaderboard').then((m) => ({ default: m.Leaderboard })))
const Privacy = lazy(() => import('./pages/Privacy').then((m) => ({ default: m.Privacy })))
const Profile = lazy(() => import('./pages/Profile').then((m) => ({ default: m.Profile })))
const Stats = lazy(() => import('./pages/Stats').then((m) => ({ default: m.Stats })))
const Suggest = lazy(() => import('./pages/Suggest').then((m) => ({ default: m.Suggest })))
const Year = lazy(() => import('./pages/Year').then((m) => ({ default: m.Year })))

registerSW({ immediate: true })
initTheme()
inject({ mode: import.meta.env.PROD ? 'production' : 'development' })

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <StoreProvider>
        <Shell>
          <Suspense fallback={<div className="loading">Načítavam…</div>}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/miesto/:slug" element={<Home />} />
            <Route path="/pokrok" element={<Stats />} />
            <Route path="/rok/:rok?" element={<Year />} />
            <Route path="/rebricek" element={<Leaderboard />} />
            <Route path="/ucet" element={<Account />} />
            <Route path="/u/:username" element={<Profile />} />
            <Route path="/navrh" element={<Suggest />} />
            <Route path="/sukromie" element={<Privacy />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          </Suspense>
        </Shell>
      </StoreProvider>
    </BrowserRouter>
  </StrictMode>,
)
