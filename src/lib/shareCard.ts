import { computeBadges } from './badges'
import { catIcon } from './catIcons'
import { loadRegionsGeo, plural, type AppData } from './data'
import { project, regionProgress, regionShapes, SK_H, SK_W, type RegionShape } from './geo'
import { bandTile, bandTileWidth, PRINT_FILL, printLevel, printTile } from './ornament'
import type { Visits } from './store'
import type { YearStats } from './year'

const IND = '#1b2c6b'
const GROUND = '#e6ecf8'
const INK = '#16224f'
const MUTED = '#56628c'
const DISPLAY = 'Podkova, Georgia, serif'
const TEXT = '"Golos Text", "Segoe UI", sans-serif'
type Ctx = CanvasRenderingContext2D

async function canvas(w: number, h: number): Promise<[HTMLCanvasElement, Ctx]> {
  // slovenské znaky sú v samostatnom súbore písma, preto text s mäkčeňmi
  await Promise.all(['800 100px Podkova', '700 40px Podkova', '600 30px "Golos Text"', '400 30px "Golos Text"'].map((f) => document.fonts.load(f, 'Môj ľščťž 0123'))).catch(() => {})
  const cv = document.createElement('canvas')
  cv.width = w
  cv.height = h
  return [cv, cv.getContext('2d')!]
}
const toBlob = (cv: HTMLCanvasElement) => new Promise<Blob>((res, rej) => cv.toBlob((b) => (b ? res(b) : rej(new Error('toBlob'))), 'image/png'))

function band(c: Ctx, y: number, w: number, h: number) {
  const step = bandTileWidth(h)
  const p = new Path2D(bandTile(h))
  c.save()
  c.beginPath()
  c.rect(0, y, w, h)
  c.clip()
  c.fillStyle = '#fff'
  for (let x = 0; x < w; x += step) {
    c.save()
    c.translate(x, y)
    c.fill(p)
    c.restore()
  }
  c.restore()
}

function icon(c: Ctx, cat: string, x: number, y: number, size: number, color: string) {
  c.save()
  c.translate(x, y)
  c.scale(size / 24, size / 24)
  c.fillStyle = c.strokeStyle = color
  c.lineCap = c.lineJoin = 'round'
  for (const p of catIcon(cat)) {
    if (p.w) {
      c.lineWidth = p.w
      c.stroke(new Path2D(p.d))
    } else c.fill(new Path2D(p.d), 'evenodd')
  }
  c.restore()
}

function outline(c: Ctx, s: RegionShape) {
  c.beginPath()
  for (const ring of s.rings) {
    ring.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)))
    c.closePath()
  }
}

/** Zmenší písmo, kým sa text nezmestí na šírku. */
function fit(c: Ctx, text: string, max: number, size: number, font: (px: number) => string, min = 24) {
  let px = size
  c.font = font(px)
  while (c.measureText(text).width > max && px > min) c.font = font((px -= 2))
  return px
}
function wrap(c: Ctx, text: string, max: number, lines: number) {
  const out: string[] = []
  let cur = ''
  for (const w of text.split(' ')) {
    const t = cur ? `${cur} ${w}` : w
    if (c.measureText(t).width > max && cur) {
      out.push(cur)
      cur = w
    } else cur = t
  }
  out.push(cur)
  if (out.length > lines) {
    out.length = lines
    while (c.measureText(out[lines - 1] + '…').width > max) out[lines - 1] = out[lines - 1].slice(0, -1)
    out[lines - 1] += '…'
  }
  return out
}

/** Obrázok s pokrokom na zdieľanie (1080×1350, formát pre Instagram a WhatsApp). */
export async function buildShareCard(data: AppData, visits: Visits, who: string, link: string): Promise<Blob> {
  const W = 1080
  const H = 1350
  const [cv, c] = await canvas(W, H)
  const main = data.places.filter((p) => p.tier === 'main')
  const done = main.filter((p) => visits.has(p.id)).length
  c.fillStyle = GROUND
  c.fillRect(0, 0, W, H)
  c.fillStyle = IND
  c.fillRect(0, 0, W, 128)
  band(c, 0, W, 128)

  c.fillStyle = INK
  fit(c, who, 960, 62, (px) => `700 ${px}px ${DISPLAY}`)
  c.fillText(who, 60, 222)

  // kraje s potlačou
  const mapW = 960
  const mapH = (mapW * SK_H) / SK_W
  const my = 262
  try {
    const shapes = regionShapes(await loadRegionsGeo(), mapW)
    const prog = regionProgress(data, new Set(visits.keys()))
    c.save()
    c.translate(60, my)
    c.lineJoin = 'round'
    for (const s of shapes) {
      const l = printLevel(prog.get(s.id)?.pct ?? 0)
      outline(c, s)
      c.fillStyle = PRINT_FILL.light[l]
      c.fill('evenodd')
      if (l) {
        const t = printTile(l, 1.7)
        const n = Math.round(t.size)
        const tile = document.createElement('canvas')
        tile.width = tile.height = n
        const tc = tile.getContext('2d')!
        tc.scale(n / t.size, n / t.size)
        tc.fillStyle = '#fff'
        tc.fill(new Path2D(t.d))
        c.fillStyle = c.createPattern(tile, 'repeat')!
        c.fill('evenodd')
      }
      c.strokeStyle = GROUND
      c.lineWidth = 6
      c.stroke()
    }
    c.restore()
  } catch {
    /* bez mapy */
  }

  const y1 = my + mapH + 72
  c.fillStyle = INK
  c.font = `800 210px ${DISPLAY}`
  c.fillText(String(done), 52, y1 + 130)
  const nw = c.measureText(String(done)).width
  c.font = `600 40px ${TEXT}`
  c.fillText(`z ${main.length} miest Slovenska`, 52 + nw + 34, y1 + 76)
  const verified = [...visits.values()].filter((v) => v.verified).length
  const badges = computeBadges(data, visits).filter((b) => b.got).length
  c.fillStyle = MUTED
  c.font = `400 34px ${TEXT}`
  c.fillText([`${badges} ${plural(badges, ['odznak', 'odznaky', 'odznakov'])}`, verified ? `${verified} overených polohou` : ''].filter(Boolean).join(', '), 52 + nw + 34, y1 + 128)

  // osem najlepších kategórií
  const cats = data.categories
    .map((cat) => {
      const all = main.filter((p) => p.cat === cat.id)
      return { id: cat.id, total: all.length, d: all.filter((p) => visits.has(p.id)).length }
    })
    .filter((x) => x.total)
    .sort((a, b) => b.d - a.d)
    .slice(0, 8)
  const y2 = y1 + 222
  const cw = (W - 120) / 8
  cats.forEach((x, i) => {
    const cx = 60 + cw * i + cw / 2
    const r = 47
    c.beginPath()
    c.arc(cx, y2 + r, r, 0, 2 * Math.PI)
    c.fillStyle = '#c3d0ec'
    c.fill()
    c.beginPath()
    c.moveTo(cx, y2 + r)
    c.arc(cx, y2 + r, r, -Math.PI / 2, -Math.PI / 2 + (2 * Math.PI * x.d) / x.total)
    c.closePath()
    c.fillStyle = IND
    c.fill()
    c.beginPath()
    c.arc(cx, y2 + r, r - 9, 0, 2 * Math.PI)
    c.fillStyle = '#fff'
    c.fill()
    icon(c, x.id, cx - 22, y2 + r - 22, 44, IND)
    c.fillStyle = INK
    c.textAlign = 'center'
    c.font = `600 27px ${TEXT}`
    c.fillText(`${x.d} z ${x.total}`, cx, y2 + 134)
    c.textAlign = 'left'
  })

  c.fillStyle = IND
  c.fillRect(0, H - 96, W, 96)
  c.fillStyle = '#fff'
  c.textAlign = 'center'
  const url = link.replace(/^https?:\/\//, '')
  fit(c, url, 940, 34, (px) => `600 ${px}px ${TEXT}`)
  c.fillText(url, W / 2, H - 37)
  return toBlob(cv)
}

/** Obrázok „Môj rok“ na výšku príbehu (1080×1920). */
export async function buildYearCard(s: YearStats, who: string | null, link: string): Promise<Blob> {
  const W = 1080
  const H = 1920
  const [cv, c] = await canvas(W, H)
  c.fillStyle = IND
  c.fillRect(0, 0, W, H)
  band(c, 0, W, 150)
  band(c, H - 150, W, 150)

  c.fillStyle = '#fff'
  const title = who ? `${who}: rok ${s.year}` : `Môj rok ${s.year}`
  fit(c, title, 940, 86, (px) => `700 ${px}px ${DISPLAY}`, 44)
  c.fillText(title, 68, 272)

  const n = String(s.places.length)
  const size = n.length > 2 ? 340 : 460
  c.font = `800 ${size}px ${DISPLAY}`
  c.fillText(n, 48, 300 + size * 0.76)
  const nw = c.measureText(n).width
  c.font = `600 48px ${TEXT}`
  const base = 300 + size * 0.76
  c.fillText(plural(s.places.length, ['nové miesto', 'nové miesta', 'nových miest']), 48 + nw + 34, base - 62)
  c.fillText('na Slovensku', 48 + nw + 34, base)

  const mapW = 940
  const mapH = (mapW * SK_H) / SK_W
  const my = base + 90
  try {
    const shapes = regionShapes(await loadRegionsGeo(), mapW)
    c.save()
    c.translate(70, my)
    c.lineJoin = 'round'
    for (const r of shapes) {
      outline(c, r)
      c.fillStyle = '#22357d'
      c.fill('evenodd')
      c.strokeStyle = '#3e54a6'
      c.lineWidth = 3
      c.stroke()
    }
    c.fillStyle = '#fff'
    for (const p of s.places) {
      const [x, y] = project(p.lon, p.lat, mapW / SK_W)
      c.beginPath()
      c.arc(x, y, s.places.length > 60 ? 8 : 10.5, 0, 2 * Math.PI)
      c.fill()
    }
    c.restore()
  } catch {
    /* bez mapy */
  }

  const fy = my + mapH + 86
  s.facts.forEach((f, i) => {
    const x = 68 + (i % 2) * 484
    const y = fy + Math.floor(i / 2) * 200
    c.fillStyle = '#fff'
    fit(c, f.title, 440, 56, (px) => `700 ${px}px ${DISPLAY}`, 34)
    c.fillText(f.title, x, y)
    c.fillStyle = '#d5def6'
    c.font = `400 34px ${TEXT}`
    wrap(c, f.text, 430, 2).forEach((l, k) => c.fillText(l, x, y + 48 + k * 44))
  })

  c.fillStyle = '#fff'
  const url = link.replace(/^https?:\/\//, '')
  fit(c, url, 940, 40, (px) => `600 ${px}px ${TEXT}`)
  c.fillText(url, 68, H - 196)
  return toBlob(cv)
}

export async function shareOrDownload(blob: Blob, text: string, url: string, name = 'been-slovensko.png') {
  const file = new File([blob], name, { type: 'image/png' })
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
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 4000)
  return 'downloaded'
}
