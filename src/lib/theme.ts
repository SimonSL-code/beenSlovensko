export type ThemePref = 'auto' | 'light' | 'dark'
const KEY = 'bs-theme'
const mq = typeof matchMedia !== 'undefined' ? matchMedia('(prefers-color-scheme: dark)') : null

export function getThemePref(): ThemePref {
  try {
    const v = localStorage.getItem(KEY)
    return v === 'light' || v === 'dark' ? v : 'auto'
  } catch {
    return 'auto'
  }
}

export function resolvedTheme(pref = getThemePref()): 'light' | 'dark' {
  return pref === 'auto' ? (mq?.matches ? 'dark' : 'light') : pref
}

export function applyTheme(pref = getThemePref()) {
  const t = resolvedTheme(pref)
  document.documentElement.dataset.theme = t
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'dark' ? '#0d1633' : '#e6ecf8')
  window.dispatchEvent(new CustomEvent('bs-theme', { detail: t }))
}

export function setThemePref(pref: ThemePref) {
  try {
    if (pref === 'auto') localStorage.removeItem(KEY)
    else localStorage.setItem(KEY, pref)
  } catch {
    /* nevadí */
  }
  applyTheme(pref)
}

export function initTheme() {
  applyTheme()
  mq?.addEventListener('change', () => getThemePref() === 'auto' && applyTheme())
}
