import { useEffect, useRef, useState } from 'react'

export function useMedia(query: string) {
  const [on, setOn] = useState(() => matchMedia(query).matches)
  useEffect(() => {
    const mq = matchMedia(query)
    const h = () => setOn(mq.matches)
    h()
    mq.addEventListener('change', h)
    return () => mq.removeEventListener('change', h)
  }, [query])
  return on
}
export const useDesktop = () => useMedia('(min-width: 900px)')

/** Dialóg: Escape zatvorí, fokus ostane vnútri a po zatvorení sa vráti tam, kde bol. */
export function useDialog(onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null)
  const close = useRef(onClose)
  close.current = onClose
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    const box = ref.current
    ;(box?.querySelector<HTMLElement>('[data-autofocus]') ?? box)?.focus({ preventScroll: true })
    const h = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        close.current()
      }
      if (e.key !== 'Tab' || !box) return
      const f = [...box.querySelectorAll<HTMLElement>('a[href],button:not(:disabled),input,select,textarea')].filter((x) => x.offsetParent !== null)
      if (!f.length) return
      const [first, last] = [f[0], f[f.length - 1]]
      if (e.shiftKey && (document.activeElement === first || !box.contains(document.activeElement))) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', h, true)
    return () => {
      document.removeEventListener('keydown', h, true)
      if (before?.isConnected) before.focus({ preventScroll: true })
    }
  }, [])
  return ref
}
