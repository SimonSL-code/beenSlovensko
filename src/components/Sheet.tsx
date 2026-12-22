import { useCallback, useEffect, useLayoutEffect, useRef, type ReactNode } from 'react'

type Props = {
  /** Výšky panela v px od najnižšej po najvyššiu, podľa výšky rodiča. */
  snaps: (h: number) => number[]
  snap: number
  onSnap: (i: number) => void
  /** Potiahnutie pod najnižší stupeň. */
  onDismiss?: () => void
  head?: ReactNode
  children: ReactNode
  className?: string
  hidden?: boolean
  label: string
  /** Pri zmene sa obsah odroluje na začiatok. */
  resetKey?: unknown
}

/** Výsuvný panel nad mapou. Kým nie je celý vysunutý, ťah hýbe panelom; potom roluje obsah. */
export function Sheet({ snaps, snap, onSnap, onDismiss, head, children, className = '', hidden, label, resetKey }: Props) {
  const box = useRef<HTMLElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const st = useRef({ snap, snaps, onSnap, onDismiss, hidden })
  st.current = { snap, snaps, onSnap, onDismiss, hidden }

  const layout = useCallback(() => {
    const el = box.current
    if (!el?.parentElement) return
    const H = el.parentElement.clientHeight
    const all = st.current.snaps(H)
    const h = st.current.hidden ? 0 : all[Math.min(st.current.snap, all.length - 1)]
    el.style.height = `${Math.round(all[all.length - 1])}px`
    el.style.top = 'auto'
    el.style.transform = `translateY(${Math.round(all[all.length - 1] - h)}px)`
    if (!st.current.hidden) el.parentElement.style.setProperty('--sheet', `${Math.round(Math.min(h, H * 0.7))}px`)
  }, [])

  useLayoutEffect(layout, [layout, snap, hidden, snaps])
  useEffect(() => {
    const p = box.current?.parentElement
    if (!p) return
    const ro = new ResizeObserver(layout)
    ro.observe(p)
    return () => ro.disconnect()
  }, [layout])
  useEffect(() => {
    body.current?.scrollTo({ top: 0 })
  }, [resetKey])

  useEffect(() => {
    const el = box.current
    if (!el) return
    let y0 = 0
    let x0 = 0
    let from = 0
    let mode: 'idle' | 'wait' | 'drag' | 'free' = 'idle'
    let last: { y: number; t: number }[] = []
    let max = 0

    const start = (e: TouchEvent) => {
      if (e.touches.length !== 1) return (mode = 'free')
      y0 = e.touches[0].clientY
      x0 = e.touches[0].clientX
      const all = st.current.snaps(el.parentElement!.clientHeight)
      max = all[all.length - 1]
      from = max - all[Math.min(st.current.snap, all.length - 1)]
      last = [{ y: y0, t: e.timeStamp }]
      mode = 'wait'
    }
    const move = (e: TouchEvent) => {
      if (mode === 'idle' || mode === 'free') return
      const y = e.touches[0].clientY
      const dy = y - y0
      if (mode === 'wait') {
        const dx = e.touches[0].clientX - x0
        if (Math.abs(dx) > Math.abs(dy)) return (mode = 'free')
        const inBody = body.current?.contains(e.target as Node)
        const full = st.current.snap === st.current.snaps(el.parentElement!.clientHeight).length - 1
        const drag = !inBody || !full || (dy > 0 && (body.current?.scrollTop ?? 0) <= 0)
        if (!drag) return (mode = 'free')
        mode = 'drag'
        el.classList.add('dragging')
      }
      if (e.cancelable) e.preventDefault()
      last.push({ y, t: e.timeStamp })
      if (last.length > 5) last.shift()
      el.style.transform = `translateY(${Math.max(0, from + dy)}px)`
    }
    const end = () => {
      if (mode !== 'drag') return (mode = 'idle')
      mode = 'idle'
      el.classList.remove('dragging')
      const all = st.current.snaps(el.parentElement!.clientHeight)
      const [a, b] = [last[0], last[last.length - 1]]
      const v = b.t > a.t ? (b.y - a.y) / (b.t - a.t) : 0
      const h = max - Math.max(0, from + b.y - y0) - v * 180
      if (st.current.onDismiss && h < all[0] * 0.6) return st.current.onDismiss()
      let best = 0
      all.forEach((s, i) => Math.abs(s - h) < Math.abs(all[best] - h) && (best = i))
      if (best === st.current.snap) layout()
      else st.current.onSnap(best)
    }
    el.addEventListener('touchstart', start, { passive: true })
    el.addEventListener('touchmove', move, { passive: false })
    el.addEventListener('touchend', end)
    el.addEventListener('touchcancel', end)
    return () => {
      el.removeEventListener('touchstart', start)
      el.removeEventListener('touchmove', move)
      el.removeEventListener('touchend', end)
      el.removeEventListener('touchcancel', end)
    }
  }, [layout])

  const count = snaps(1000).length
  const full = snap === count - 1
  return (
    <section ref={box} className={`sheet ${className}${full ? ' open-full' : ''}`} aria-label={label} inert={hidden}>
      <button className="sheet-grip" onClick={() => onSnap(full ? Math.max(0, count - 2) : snap + 1)} aria-label={full ? 'Zmenšiť panel' : 'Zväčšiť panel'} aria-expanded={full} />
      {head && <div className="sheet-head">{head}</div>}
      <div className="sheet-body" ref={body}>
        {children}
      </div>
    </section>
  )
}
