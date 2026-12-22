// Generuje public/og.png, náhľad pri zdieľaní odkazu (1200×630). Texty kreslí prehliadač, aby sedeli písma appky.
//   npx playwright install chromium   (alebo CHROME=/cesta/k/chrome)
//   node --experimental-strip-types scripts/og/og.mjs
import { readFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { regionShapes, shapePath, SK_H, SK_W } from '../../src/lib/geo.ts'
import { bandTile, bandTileWidth, printLevel, printTile } from '../../src/lib/ornament.ts'

const font = (f) => `data:font/woff2;base64,${readFileSync(`node_modules/@fontsource-variable/${f}-wght-normal.woff2`).toString('base64')}`
const face = (name, f, range) => `@font-face{font-family:'${name}';font-weight:400 900;src:url(${font(f)}) format('woff2');unicode-range:${range}}`
const EXT = 'U+0100-02BA'
const LAT = 'U+0000-00FF,U+2000-206F'
const geo = JSON.parse(readFileSync('public/data/regions.json', 'utf8'))
const W = 640
// ukážkový pokrok krajov podľa id (BA, TT, TN, NR, ZA, BB, PO, KE)
const demo = { 1: 82, 2: 10, 3: 44, 4: 8, 5: 90, 6: 24, 7: 76, 8: 40 }
const pats = [1, 2, 3, 4].map((l) => { const t = printTile(l, 1.15); return `<pattern id="p${l}" width="${t.size}" height="${t.size}" patternUnits="userSpaceOnUse"><path d="${t.d}" fill="#1b2c6b"/></pattern>` }).join('')
const FILL = ['#2b3f8c', '#5269b8', '#8ea3e2', '#c3d0f3', '#ffffff']
const map = regionShapes(geo, W).map((s) => { const l = printLevel(demo[s.id]); const d = shapePath(s); return `<path d="${d}" fill="${FILL[l]}"/>${l ? `<path d="${d}" fill="url(#p${l})"/>` : ''}<path d="${d}" fill="none" stroke="#1b2c6b" stroke-width="4" stroke-linejoin="round"/>` }).join('')
const band = (h) => `<svg width="1200" height="${h}"><defs><pattern id="b" width="${bandTileWidth(h)}" height="${h}" patternUnits="userSpaceOnUse"><path d="${bandTile(h)}" fill="#fff"/></pattern></defs><rect width="1200" height="${h}" fill="url(#b)"/></svg>`
const html = `<style>${face('Podkova', 'podkova/files/podkova-latin-ext', EXT)}${face('Podkova', 'podkova/files/podkova-latin', LAT)}${face('Golos', 'golos-text/files/golos-text-latin-ext', EXT)}${face('Golos', 'golos-text/files/golos-text-latin', LAT)}
*{margin:0}body{width:1200px;height:630px;background:#1b2c6b;color:#fff;font-family:Golos;position:relative;overflow:hidden}
.t{position:absolute;top:0;left:0}.b{position:absolute;bottom:0;left:0}svg{display:block}
h1{position:absolute;left:64px;top:158px;font:800 92px/0.98 Podkova}p{position:absolute;left:66px;top:366px;width:430px;font-size:29px;line-height:1.38;color:#d5def6}
.m{position:absolute;right:46px;top:150px}</style>
<div class="t">${band(88)}</div><h1>Been<br>Slovensko</h1><p>Odškrtni si hrady, jaskyne, štíty, plesá a ďalšie z 350 miest, kde si už bol.</p>
<div class="m"><svg width="${W + 8}" height="${Math.round((W * SK_H) / SK_W) + 8}" viewBox="-4 -4 ${W + 8} ${Math.round((W * SK_H) / SK_W) + 8}"><defs>${pats}</defs>${map}</svg></div><div class="b">${band(88)}</div>`
const b = await chromium.launch({ executablePath: process.env.CHROME })
const page = await b.newPage({ viewport: { width: 1200, height: 630 } })
await page.setContent(html)
await page.evaluate(() => document.fonts.ready)
await page.waitForTimeout(300)
await page.screenshot({ path: 'public/og.png' })
await b.close()
console.log('public/og.png hotové')
