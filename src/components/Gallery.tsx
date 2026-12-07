import { useEffect, useState } from 'react'
import { loadPhotos, type Photo } from '../lib/photos'
import './gallery.css'

export function Gallery({ wiki, qid, name, obec }: { wiki: string | null; qid: string | null; name: string; obec: string | null }) {
  const [photos, setPhotos] = useState<Photo[] | null>(null)
  const [open, setOpen] = useState<number | null>(null)

  useEffect(() => {
    setPhotos(null)
    setOpen(null)
    if (!wiki && !qid) return setPhotos([])
    let alive = true
    loadPhotos(wiki, qid, name, obec).then((p) => alive && setPhotos(p))
    return () => {
      alive = false
    }
  }, [wiki, qid, name, obec])

  useEffect(() => {
    if (open === null) return
    const h = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(null)
      if (e.key === 'ArrowRight') setOpen((i) => (i === null ? i : (i + 1) % photos!.length))
      if (e.key === 'ArrowLeft') setOpen((i) => (i === null ? i : (i - 1 + photos!.length) % photos!.length))
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [open, photos])

  if (photos === null) return <div className="gallery loading-strip" aria-hidden />
  if (!photos.length) return null
  const cur = open !== null ? photos[open] : null

  return (
    <>
      <div className="gallery" role="list" aria-label="Fotografie">
        {photos.map((p, i) => (
          <button key={p.full} role="listitem" className="gallery-item" onClick={() => setOpen(i)} aria-label={`Zväčšiť fotku: ${p.title}`}>
            <img src={p.thumb} alt={p.title} loading="lazy" />
          </button>
        ))}
      </div>
      {cur && (
        <div className="lightbox" role="dialog" aria-modal="true" aria-label={cur.title} onClick={() => setOpen(null)}>
          <figure onClick={(e) => e.stopPropagation()}>
            <img src={cur.full} alt={cur.title} />
            <figcaption>
              <span>{cur.title}</span>
              <span className="credit">
                Foto: {cur.author}
                {cur.license && ` · ${cur.license}`} ·{' '}
                <a href={cur.page} target="_blank" rel="noreferrer">
                  Wikimedia Commons ↗
                </a>
              </span>
            </figcaption>
          </figure>
          {photos.length > 1 && (
            <>
              <button className="lb-nav prev" onClick={(e) => (e.stopPropagation(), setOpen((open! - 1 + photos.length) % photos.length))} aria-label="Predchádzajúca">
                ‹
              </button>
              <button className="lb-nav next" onClick={(e) => (e.stopPropagation(), setOpen((open! + 1) % photos.length))} aria-label="Ďalšia">
                ›
              </button>
            </>
          )}
          <button className="lb-close" onClick={() => setOpen(null)} aria-label="Zavrieť">
            ✕
          </button>
          <span className="lb-count">
            {open! + 1} / {photos.length}
          </span>
        </div>
      )}
    </>
  )
}
