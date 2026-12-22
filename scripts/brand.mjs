// Nakreslí public/icon.svg: odtlačok modrotlače s hradom. Spusti ručne, keď sa zmení značka:
//   node --experimental-strip-types scripts/brand.mjs
import fs from 'node:fs'
import { catIcon } from '../src/lib/catIcons.ts'
import { dotRing, petals } from '../src/lib/ornament.ts'

const c = 256
const k = 9.6
const castle = catIcon('hrady').map((p) => `<path d="${p.d}" fill-rule="evenodd"/>`).join('')
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="116" fill="#1b2c6b"/>
  <circle cx="${c}" cy="${c}" r="134" fill="#fff"/>
  <path fill="#fff" d="${petals(c, c, 156, 222, 17, 16)}"/>
  <path fill="#fff" d="${dotRing(c, c, 212, 16, 7.5, Math.PI / 16)}"/>
  <g transform="translate(${c - 12 * k} ${c - 12.8 * k}) scale(${k})" fill="#1b2c6b">${castle}</g>
</svg>
`
fs.writeFileSync('public/icon.svg', svg)
