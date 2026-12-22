import { useEffect, useState } from 'react'
import { Icon } from './Icon'

type BIPEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }
// udalosť príde raz po načítaní, výzva sa ukáže až neskôr
let saved: BIPEvent | null = null
const subs = new Set<() => void>()
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault()
  saved = e as BIPEvent
  subs.forEach((f) => f())
})

const HIDE = 'bs-install-hide'
export function InstallHint() {
  const [evt, setEvt] = useState(saved)
  const [hidden, setHidden] = useState(() => localStorage.getItem(HIDE) === '1')
  const standalone = matchMedia('(display-mode: standalone)').matches
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent)
  useEffect(() => {
    const f = () => setEvt(saved)
    subs.add(f)
    return () => void subs.delete(f)
  }, [])
  if (hidden || standalone || (!evt && !ios)) return null
  const close = () => {
    localStorage.setItem(HIDE, '1')
    setHidden(true)
  }
  return (
    <div className="install">
      <Icon name="phoneapp" />
      <span>{evt ? 'Pridaj si Been Slovensko na plochu.' : 'Na plochu ju pridáš cez Zdieľať a Pridať na plochu.'}</span>
      {evt && (
        <button
          className="btn btn-small btn-primary"
          onClick={async () => {
            await evt.prompt()
            saved = null
            setEvt(null)
            close()
          }}
        >
          Pridať
        </button>
      )}
      <button className="icon-btn" onClick={close} aria-label="Skryť">
        <Icon name="close" size={18} />
      </button>
    </div>
  )
}
