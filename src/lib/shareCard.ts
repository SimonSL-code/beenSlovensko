import { computeBadges } from './badges'
import { loadRegionsGeo, type AppData } from './data'
import { progressColor, regionProgress, regionShapes, SK_H, SK_W } from './geo'
import type { Visits } from './store'

const W = 1080
const H = 1350
const GREEN = '#1f4d3a'
const GOLD = '#e0a526'
const CREAM = '#f6f1e7'
const INK = '#1d2a24'
const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'

function roundRect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath()
  c.moveTo(x + r, y)
  c.arcTo(x + w, y, x + w, y + h, r)
  c.arcTo(x + w, y + h, x, y + h, r)
  c.arcTo(x, y + h, x, y, r)
  c.arcTo(x, y, x + w, y, r)
  c.closePath()
}

/** Obrázok s pokrokom na zdieľanie (1080×1350, formát pre Instagram/WhatsApp). */
export async function buildShareCard(data: AppData, visits: Visits, who: string, link: string): Promise<Blob> {
  const cv = document.createElement('canvas')
  cv.width = W
  cv.height = H
  const c = cv.getContext('2d')!
  const main = data.places.filter((p) => p.tier === 'main')
  const done = main.filter((p) => visits.has(p.id)).length
  const pctAll = main.length ? Math.round((done / main.length) * 100) : 0

  c.fillStyle = CREAM
  c.fillRect(0, 0, W, H)

  // hlavička
  c.fillStyle = GREEN
  c.fillRect(0, 0, W, 210)
  c.fillStyle = '#fff'
  c.font = `800 54px ${FONT}`
  c.fillText('Been ', 60, 100)
  const bw = c.measureText('Been ').width
  c.fillStyle = GOLD
  c.fillText('Slovensko', 60 + bw, 100)
  c.fillStyle = 'rgba(255,255,255,0.85)'
  c.font = `500 34px ${FONT}`
  c.fillText(who, 60, 160)

  // veľké číslo
  c.fillStyle = INK
  c.font = `800 150px ${FONT}`
  c.fillText(`${pctAll} %`, 60, 380)
  c.font = `500 36px ${FONT}`
  c.fillStyle = '#5b6660'
  c.fillText(`${done} z ${main.length} zaujímavostí Slovenska`, 64, 435)
  const bonus = data.places.filter((p) => p.tier === 'bonus' && visits.has(p.id)).length
  const verified = [...visits.values()].filter((v) => v.verified).length
  const badges = computeBadges(data, visits).filter((b) => b.got).length
  const extras = [bonus ? `+${bonus} bonusových` : '', verified ? `📍 ${verified} overených` : '', `🏅 ${badges} odznakov`].filter(Boolean).join('   ·   ')
  c.font = `500 30px ${FONT}`
  c.fillText(extras, 64, 485)

  // mapa krajov
  const mapW = 840
  const mapH = (mapW * SK_H) / SK_W
  const mx = (W - mapW) / 2
  const my = 530
  try {
    const geo = await loadRegionsGeo()
    const shapes = regionShapes(geo, mapW)
    const prog = regionProgress(data, new Set(visits.keys()))
    c.save()
    c.translate(mx, my)
    for (const s of shapes) {
      c.beginPath()
      for (const ring of s.rings) {
        ring.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)))
        c.closePath()
      }
      c.fillStyle = progressColor(prog.get(s.id)?.pct ?? 0)
      c.fill('evenodd')
      c.strokeStyle = CREAM
      c.lineWidth = 4
      c.lineJoin = 'round'
      c.stroke()
    }
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.font = `800 30px ${FONT}`
    for (const s of shapes) {
      const p = prog.get(s.id)?.pct ?? 0
      c.lineWidth = 6
      c.strokeStyle = p >= 60 ? 'rgba(20,50,37,0.55)' : 'rgba(255,253,248,0.85)'
      c.strokeText(`${p} %`, s.label[0], s.label[1])
      c.fillStyle = p >= 60 ? '#fff' : '#3b2f12'
      c.fillText(`${p} %`, s.label[0], s.label[1])
    }
    c.restore()
  } catch {
    /* bez mapy */
  }

  // kategórie (3 stĺpce)
  const cats = data.categories
    .map((cat) => {
      const all = main.filter((p) => p.cat === cat.id)
      return { cat, total: all.length, d: all.filter((p) => visits.has(p.id)).length }
    })
    .filter((x) => x.total)
  const top = my + mapH + 36
  const colW = (W - 120 - 40) / 3
  const rowH = 52
  const rows = Math.ceil(cats.length / 3)
  c.textAlign = 'left'
  c.textBaseline = 'alphabetic'
  cats.forEach((x, i) => {
    const col = Math.floor(i / rows)
    const row = i % rows
    const x0 = 60 + col * (colW + 20)
    const y0 = top + row * rowH
    if (y0 + rowH > H - 84) return
    c.font = `600 24px ${FONT}`
    c.fillStyle = INK
    const label = `${x.cat.icon} ${x.cat.name}`
    let t = label
    while (c.measureText(t).width > colW - 70 && t.length > 4) t = t.slice(0, -1)
    c.fillText(t === label ? t : t + '…', x0, y0 + 22)
    c.textAlign = 'right'
    c.fillStyle = '#5b6660'
    c.fillText(`${x.d}/${x.total}`, x0 + colW, y0 + 22)
    c.textAlign = 'left'
    roundRect(c, x0, y0 + 31, colW, 9, 4.5)
    c.fillStyle = '#e4dccb'
    c.fill()
    if (x.d) {
      roundRect(c, x0, y0 + 31, Math.max(9, (colW * x.d) / x.total), 9, 4.5)
      c.fillStyle = x.cat.color
      c.fill()
    }
  })

  // päta
  c.fillStyle = GREEN
  c.fillRect(0, H - 80, W, 80)
  c.fillStyle = '#fff'
  c.font = `600 30px ${FONT}`
  c.textAlign = 'center'
  c.fillText(link.replace(/^https?:\/\//, ''), W / 2, H - 30)

  return new Promise((res, rej) => cv.toBlob((b) => (b ? res(b) : rej(new Error('toBlob'))), 'image/png'))
}

export async function shareOrDownload(blob: Blob, text: string, url: string) {
  const file = new File([blob], 'been-slovensko.png', { type: 'image/png' })
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean }
  if (nav.share && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], text: `${text} ${url}` })
      return 'shared'
    } catch (e) {
      if ((e as DOMException)?.name === 'AbortError') return 'aborted'
    }
  }
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = 'been-slovensko.png'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 4000)
  return 'downloaded'
}
