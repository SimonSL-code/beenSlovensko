// Generuje public/og.png – náhľad pri zdieľaní odkazu (1200×630)
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const here = dirname(fileURLToPath(import.meta.url))
const { paths, dots } = JSON.parse(readFileSync(join(here, 'data.json'), 'utf8'))
const W = 1200
const H = 630

function progressColor(p) {
  const stops = [
    [0, [236, 230, 216]],
    [1, [244, 222, 160]],
    [50, [224, 165, 38]],
    [100, [31, 77, 58]],
  ]
  for (let i = 1; i < stops.length; i++) {
    const [p1, c1] = stops[i]
    const [p0, c0] = stops[i - 1]
    if (p <= p1) {
      const t = (p - p0) / (p1 - p0)
      return `rgb(${c0.map((v, k) => Math.round(v + (c1[k] - v) * t)).join(',')})`
    }
  }
  return 'rgb(31,77,58)'
}

// ukážkový pokrok v krajoch (BA, TT, TN, NR, ZA, BB, PO, KE)
const demo = [58, 34, 46, 22, 63, 51, 69, 39]
let seed = 7
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)

const regions = paths
  .split('|')
  .map((d, i) => `<path d="${d}" fill="${progressColor(demo[i])}" stroke="#f6f1e7" stroke-width="2.4" stroke-linejoin="round"/>`)
  .join('')

const pts = dots
  .split(';')
  .map((s) => s.split(','))
  .map(([x, y, c]) => {
    const visited = rnd() < 0.45
    return visited
      ? `<circle cx="${x}" cy="${y}" r="4.6" fill="#${c}" stroke="#fffdf8" stroke-width="1.4"/>`
      : `<circle cx="${x}" cy="${y}" r="4" fill="#fffdf8" stroke="#${c}" stroke-width="1.8"/>`
  })
  .join('')

// jemné „vrstevnice" v pozadí
const contours = Array.from({ length: 16 }, (_, i) => {
  const y0 = 20 + i * 42
  let d = `M -20 ${y0}`
  for (let x = 0; x <= W + 40; x += 40) {
    const y = y0 + Math.sin(x / 140 + i * 0.7) * 16 + Math.sin(x / 57 + i) * 5
    d += ` L ${x} ${y.toFixed(1)}`
  }
  return `<path d="${d}" fill="none" stroke="#ffffff" stroke-opacity="${i % 4 === 0 ? 0.07 : 0.035}" stroke-width="${i % 4 === 0 ? 1.6 : 1}"/>`
}).join('')

const pill = (x, label) => {
  const w = label.length * 12.6 + 40
  return {
    w,
    svg: `<g transform="translate(${x},0)"><rect width="${w}" height="46" rx="23" fill="rgba(255,255,255,0.07)" stroke="#e0a526" stroke-opacity="0.75" stroke-width="1.6"/><text x="${w / 2}" y="30.5" text-anchor="middle" font-size="21" font-weight="600" fill="#f6f1e7">${label}</text></g>`,
  }
}
let px = 0
const pills = ['350 miest', '8 krajov', 'výzvy a odznaky']
  .map((l) => {
    const p = pill(px, l)
    px += p.w + 12
    return p.svg
  })
  .join('')

const pct = 62
const R = 52
const C = 2 * Math.PI * R

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#10291f"/>
      <stop offset="0.55" stop-color="#1a4433"/>
      <stop offset="1" stop-color="#235640"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.72" cy="0.52" r="0.5">
      <stop offset="0" stop-color="#e0a526" stop-opacity="0.16"/>
      <stop offset="1" stop-color="#e0a526" stop-opacity="0"/>
    </radialGradient>
    <filter id="sh" x="-10%" y="-10%" width="120%" height="130%">
      <feGaussianBlur in="SourceAlpha" stdDeviation="9"/>
      <feOffset dy="10" result="b"/>
      <feComponentTransfer><feFuncA type="linear" slope="0.45"/></feComponentTransfer>
      <feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
  </defs>
  <rect width="${W}" height="${H}" fill="url(#bg)"/>
  ${contours}
  <rect width="${W}" height="${H}" fill="url(#glow)"/>

  <g font-family="Inter, sans-serif">
    <g transform="translate(72,92)">
      <rect width="44" height="44" rx="11" fill="#e0a526"/>
      <path d="M12 23.5 l7 7 l13.5 -15" fill="none" stroke="#10291f" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
      <text x="58" y="31" font-size="21" font-weight="600" fill="#e8e2d3" letter-spacing="2.5">MAPA TVOJICH VÝLETOV</text>
    </g>
    <text x="68" y="232" font-size="92" font-weight="800" fill="#ffffff" letter-spacing="-2">Been</text>
    <text x="68" y="326" font-size="92" font-weight="800" fill="#e0a526" letter-spacing="-2">Slovensko</text>
    <text font-size="27" fill="#e8e2d3" font-weight="500">
      <tspan x="72" y="388">Odškrtni si hrady, jaskyne, štíty,</tspan>
      <tspan x="72" y="424">plesá a ďalšie miesta, ktoré si</tspan>
      <tspan x="72" y="460">na Slovensku navštívil.</tspan>
    </text>
    <g transform="translate(72,498)">${pills}</g>
    <text x="72" y="590" font-size="22" fill="#a9b8ae" font-weight="500">been-slovensko.vercel.app · zadarmo, aj na mobile</text>
  </g>

  <g transform="translate(572,182)" filter="url(#sh)">${regions}</g>
  <g transform="translate(572,182)">${pts}</g>

  <g transform="translate(1088,112)" font-family="Inter, sans-serif">
    <circle r="66" fill="#fffdf8"/>
    <circle r="${R}" fill="none" stroke="#ece6d8" stroke-width="12"/>
    <circle r="${R}" fill="none" stroke="#e0a526" stroke-width="12" stroke-linecap="round"
      stroke-dasharray="${((C * pct) / 100).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90)"/>
    <text y="6" text-anchor="middle" font-size="30" font-weight="800" fill="#1d2420">${pct} %</text>
    <text y="30" text-anchor="middle" font-size="13" font-weight="600" fill="#6b716c">navštívené</text>
  </g>
</svg>`

await sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toFile(join(here, '../../public/og.png'))
console.log('public/og.png hotové')
