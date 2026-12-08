import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { inject } from '@vercel/analytics'
import { registerSW } from 'virtual:pwa-register'
import { Shell } from './components/Shell'
import './index.css'
import './components/features.css'
import { StoreProvider } from './lib/store'
import { initTheme } from './lib/theme'
import { Account } from './pages/Account'
import { Home } from './pages/Home'
import { Leaderboard } from './pages/Leaderboard'
import { Privacy } from './pages/Privacy'
import { Profile } from './pages/Profile'
import { Stats } from './pages/Stats'
import { Suggest } from './pages/Suggest'

registerSW({ immediate: true })
initTheme()
inject({ mode: import.meta.env.PROD ? 'production' : 'development' })

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <StoreProvider>
        <Shell>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/miesto/:slug" element={<Home />} />
            <Route path="/pokrok" element={<Stats />} />
            <Route path="/rebricek" element={<Leaderboard />} />
            <Route path="/ucet" element={<Account />} />
            <Route path="/u/:username" element={<Profile />} />
            <Route path="/navrh" element={<Suggest />} />
            <Route path="/sukromie" element={<Privacy />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Shell>
      </StoreProvider>
    </BrowserRouter>
  </StrictMode>,
)
