import { useEffect, useRef, useState } from 'react'
import { useStore } from '../lib/store'
import { sb } from '../lib/supabase'
import { Icon } from './Icon'

type Photo = { id: number; path: string; url: string | null }
const BUCKET = 'visit-photos'

/** Zmenší fotku na max. 1600 px a uloží ako JPEG (aby sa zmestila do 5 MB a šetrila dáta). */
async function shrink(file: File, max = 1600): Promise<Blob> {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' } as ImageBitmapOptions)
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height))
  const c = document.createElement('canvas')
  c.width = Math.round(bmp.width * k)
  c.height = Math.round(bmp.height * k)
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height)
  bmp.close()
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('toBlob'))), 'image/jpeg', 0.82))
}

/** Súkromný denník k návšteve: poznámka a vlastné fotky (vidíš ich len ty). */
export function Journal({ placeId }: { placeId: number }) {
  const { session, toast } = useStore()
  const uid = session?.user.id
  const [note, setNote] = useState('')
  const [saved, setSaved] = useState('')
  const [photos, setPhotos] = useState<Photo[]>([])
  const [busy, setBusy] = useState(false)
  const [big, setBig] = useState<Photo | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!uid) return
    let alive = true
    setNote('')
    setSaved('')
    setPhotos([])
    ;(async () => {
      const [{ data: j }, { data: ph }] = await Promise.all([
        sb.from('journal').select('note').eq('user_id', uid).eq('place_id', placeId).maybeSingle(),
        sb.from('visit_photos').select('id,path').eq('user_id', uid).eq('place_id', placeId).order('created_at'),
      ])
      if (!alive) return
      setNote(j?.note ?? '')
      setSaved(j?.note ?? '')
      const rows = (ph ?? []) as { id: number; path: string }[]
      if (!rows.length) return
      const { data: signed } = await sb.storage.from(BUCKET).createSignedUrls(rows.map((r) => r.path), 3600)
      if (!alive) return
      setPhotos(rows.map((r, i) => ({ ...r, url: signed?.[i]?.signedUrl ?? null })))
    })()
    return () => {
      alive = false
    }
  }, [uid, placeId])

  if (!uid) return <p className="muted small">Prihlás sa a k návšteve si môžeš pridať vlastné fotky a poznámky.</p>

  const saveNote = async () => {
    if (note === saved) return
    const { error } = note.trim()
      ? await sb.from('journal').upsert({ user_id: uid, place_id: placeId, note: note.trim(), updated_at: new Date().toISOString() })
      : await sb.from('journal').delete().eq('user_id', uid).eq('place_id', placeId)
    if (error) return toast('Poznámku sa nepodarilo uložiť')
    setSaved(note)
    toast('Poznámka je uložená')
  }

  const upload = async (files: FileList | null) => {
    if (!files?.length) return
    setBusy(true)
    try {
      for (const f of [...files].slice(0, 6)) {
        const blob = await shrink(f)
        const path = `${uid}/${placeId}/${crypto.randomUUID()}.jpg`
        const up = await sb.storage.from(BUCKET).upload(path, blob, { contentType: 'image/jpeg' })
        if (up.error) throw up.error
        const { data: row, error } = await sb.from('visit_photos').insert({ user_id: uid, place_id: placeId, path }).select('id,path').single()
        if (error) throw error
        const { data: s } = await sb.storage.from(BUCKET).createSignedUrl(path, 3600)
        setPhotos((ps) => [...ps, { ...(row as { id: number; path: string }), url: s?.signedUrl ?? null }])
      }
    } catch {
      toast('Fotku sa nepodarilo nahrať')
    } finally {
      setBusy(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const remove = async (p: Photo) => {
    await sb.storage.from(BUCKET).remove([p.path])
    await sb.from('visit_photos').delete().eq('id', p.id)
    setPhotos((ps) => ps.filter((x) => x.id !== p.id))
    setBig(null)
  }

  return (
    <div className="journal">
      <h3>Môj denník</h3>
      <textarea
        value={note}
        onChange={(e) => setNote(e.target.value)}
        onBlur={saveNote}
        placeholder="S kým si tu bol, aké bolo počasie, čo ťa zaujalo…"
        rows={3}
        maxLength={4000}
        aria-label="Poznámka k návšteve"
      />
      {note !== saved && (
        <button className="btn btn-small btn-ghost" onClick={saveNote}>
          Uložiť poznámku
        </button>
      )}
      <div className="my-photos">
        {photos.map((p) => (
          <button key={p.id} className="my-photo" onClick={() => setBig(p)} aria-label="Zväčšiť fotku">
            {p.url && <img src={p.url} alt="" loading="lazy" />}
          </button>
        ))}
        <button className="my-photo add" onClick={() => fileRef.current?.click()} disabled={busy} aria-label="Pridať fotky">
          <Icon name={busy ? 'clock' : 'camera'} size={28} />
        </button>
        <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => upload(e.target.files)} />
      </div>
      <p className="muted tiny">Fotky a poznámky vidíš iba ty.</p>
      {big && (
        <div className="lightbox" role="dialog" aria-modal="true" onClick={() => setBig(null)}>
          {big.url && <img src={big.url} alt="" onClick={(e) => e.stopPropagation()} />}
          <div className="lb-bar" onClick={(e) => e.stopPropagation()}>
            <button className="btn btn-small btn-outline" onClick={() => remove(big)}>
              Zmazať fotku
            </button>
            <button className="btn btn-small btn-paper" onClick={() => setBig(null)}>
              Zavrieť
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
