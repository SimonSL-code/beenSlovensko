import { useEffect, useMemo, useState } from 'react'
import { useDialog } from '../lib/hooks'
import { printTile } from '../lib/ornament'
import { loadPhotos, type Photo } from '../lib/photos'
import { Icon } from './Icon'
import { Medal } from './Print'

function Pattern() {
  const t = useMemo(() => printTile(3, 1.6), [])
  return (
    <svg className="hero-pat" aria-hidden="true">
      <defs>
        <pattern id="hero-tile" width={t.size} height={t.size} patternUnits="userSpaceOnUse">
          <path d={t.d} fill="#fff" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#hero-tile)" />
    </svg>
  )
}

/** Fotky miesta na celú šírku. Bez fotky ukáže odtlačok kategórie, nie prázdne miesto. */
export function Hero({ ready, wiki, qid, name, obec, cat }: { ready: boolean; wiki: string | null; qid: string | null; name: string; obec: string | null; cat: string }) {
  const [photos, setPhotos] = useState<Photo[] | null>(null)
  const [at, setAt] = useState(0)
  const [open, setOpen] = useState<number | null>(null)

  useEffect(() => {
    setPhotos(null)
    setAt(0)
    setOpen(null)
    if (!ready) return
    if (!wiki && !qid) return setPhotos([])
    let alive = true
    loadPhotos(wiki, qid, name, obec).then((p) => alive && setPhotos(p))
    return () => {
      alive = false
    }
  }, [ready, wiki, qid, name, obec])

  if (!photos?.length)
    return (
      <div className="hero blank" aria-hidden="true">
        <Pattern />
        <Medal cat={cat} size={176} />
      </div>
    )
  const cur = photos[at]
  return (
    <div className="hero">
      <div
        className="hero-strip"
        role="group"
        aria-label="Fotografie"
        onScroll={(e) => {
          const i = Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth)
          if (i !== at && photos[i]) setAt(i)
        }}
      >
        {photos.map((p, i) => (
          <button key={p.full} onClick={() => setOpen(i)} aria-label={`Zväčšiť fotku ${i + 1} z ${photos.length}: ${p.title}`} tabIndex={i === at ? 0 : -1}>
            {Math.abs(i - at) < 3 && <img src={p.thumb} alt={p.title} onError={(e) => (e.currentTarget.style.visibility = 'hidden')} />}
          </button>
        ))}
      </div>
      <span className="hero-credit">
        {photos.length > 1 && `${at + 1} z ${photos.length}, `}foto {cur.author}
        {cur.license && `, ${cur.license}`}
      </span>
      {open !== null && <Lightbox photos={photos} start={open} onClose={() => setOpen(null)} />}
    </div>
  )
}

function Lightbox({ photos, start, onClose }: { photos: Photo[]; start: number; onClose: () => void }) {
  const [i, setI] = useState(start)
  const box = useDialog(onClose)
  const n = photos.length
  const cur = photos[i]
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') setI((x) => (x + 1) % n)
      if (e.key === 'ArrowLeft') setI((x) => (x - 1 + n) % n)
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [n])
  return (
    <div ref={box} className="lightbox" role="dialog" aria-modal="true" aria-label={cur.title} tabIndex={-1} onClick={onClose}>
      <figure onClick={(e) => e.stopPropagation()}>
        <img src={cur.full} alt={cur.title} />
        <figcaption>
          <span>{cur.title}</span>
          <span className="credit">
            Foto {cur.author}
            {cur.license && `, ${cur.license}`},{' '}
            <a href={cur.page} target="_blank" rel="noreferrer">
              Wikimedia Commons
            </a>
          </span>
        </figcaption>
      </figure>
      {n > 1 && (
        <>
          <button className="icon-btn lb-nav prev" onClick={(e) => (e.stopPropagation(), setI((i - 1 + n) % n))} aria-label="Predchádzajúca fotka">
            <Icon name="back" />
          </button>
          <button className="icon-btn lb-nav next" onClick={(e) => (e.stopPropagation(), setI((i + 1) % n))} aria-label="Ďalšia fotka">
            <Icon name="next" />
          </button>
        </>
      )}
      <button className="icon-btn lb-close" onClick={onClose} aria-label="Zavrieť" data-autofocus>
        <Icon name="close" />
      </button>
      <span className="lb-count">
        {i + 1} z {n}
      </span>
    </div>
  )
}
