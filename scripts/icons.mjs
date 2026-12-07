import sharp from 'sharp'
import fs from 'fs'
const src = process.argv[2] ?? 'public/icon.svg', out = process.argv[3] ?? 'public'
const svg = fs.readFileSync(src)
await sharp(svg).resize(192, 192).png().toFile(`${out}/icon-192.png`)
await sharp(svg).resize(512, 512).png().toFile(`${out}/icon-512.png`)
await sharp(svg).resize(180, 180).flatten({ background: '#1f4d3a' }).png().toFile(`${out}/apple-touch-icon.png`)
// maskable: obsah zmenšený do bezpečnej zóny na plnom pozadí
const inner = await sharp(svg).resize(400, 400).png().toBuffer()
await sharp({ create: { width: 512, height: 512, channels: 4, background: '#1f4d3a' } }).composite([{ input: inner, top: 56, left: 56 }]).png().toFile(`${out}/icon-maskable-512.png`)
console.log('ok')
