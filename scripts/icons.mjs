// Ikony appky z public/icon.svg (zdroj: scripts/brand.mjs)
import sharp from 'sharp'
import fs from 'fs'
const src = process.argv[2] ?? 'public/icon.svg', out = process.argv[3] ?? 'public'
const BG = '#1b2c6b'
const svg = fs.readFileSync(src)
await sharp(svg).resize(192, 192).png().toFile(`${out}/icon-192.png`)
await sharp(svg).resize(512, 512).png().toFile(`${out}/icon-512.png`)
await sharp(svg).resize(180, 180).flatten({ background: BG }).png().toFile(`${out}/apple-touch-icon.png`)
const inner = await sharp(svg).resize(420, 420).png().toBuffer()
await sharp({ create: { width: 512, height: 512, channels: 4, background: BG } }).composite([{ input: inner, top: 46, left: 46 }]).png().toFile(`${out}/icon-maskable-512.png`)
console.log('ok')
