// Ornamenty modrotlače ako SVG cesty. Kreslí ich React (<path>) aj canvas (Path2D).
const n = (v: number) => +v.toFixed(2)

export function dot(cx: number, cy: number, r: number) {
  return `M${n(cx - r)} ${n(cy)}a${n(r)} ${n(r)} 0 1 0 ${n(2 * r)} 0a${n(r)} ${n(r)} 0 1 0 ${n(-2 * r)} 0Z`
}

export function dotRing(cx: number, cy: number, r: number, count: number, size: number, offset = 0) {
  let d = ''
  for (let i = 0; i < count; i++) {
    const a = (2 * Math.PI * i) / count + offset
    d += dot(cx + r * Math.cos(a), cy + r * Math.sin(a), size)
  }
  return d
}

/** Lupienok v tvare kvapky od polomeru r0 po r1. */
export function petal(cx: number, cy: number, angle: number, r0: number, r1: number, width: number) {
  const c = Math.cos(angle)
  const s = Math.sin(angle)
  const t = (x: number, y: number) => `${n(cx + x * c - y * s)} ${n(cy + x * s + y * c)}`
  const m = (r0 + r1 * 1.6) / 2.6
  return `M${t(r0, 0)}C${t(m, -width)} ${t(r1, -width)} ${t(r1, 0)}C${t(r1, width)} ${t(m, width)} ${t(r0, 0)}Z`
}

export function petals(cx: number, cy: number, r0: number, r1: number, width: number, count: number) {
  let d = ''
  for (let i = 0; i < count; i++) d += petal(cx, cy, (2 * Math.PI * i) / count, r0, r1, width)
  return d
}

export function flower(cx: number, cy: number, r: number, count = 8) {
  return petals(cx, cy, r * 0.24, r * 0.8, r * 0.2, count) + dot(cx, cy, r * 0.13) + dotRing(cx, cy, r * 0.93, count, r * 0.055, Math.PI / count)
}

/** Medailón po vrstvách zvnútra von – pri oslave sa „otláčajú“ postupne. Stred je biely kruh s polomerom 0,44·c. */
export function medalLayers(size: number): string[] {
  const c = size / 2
  let outer = ''
  for (let i = 0; i < 16; i++) {
    const a = (2 * Math.PI * i) / 16
    outer += flower(c + c * 0.92 * Math.cos(a), c + c * 0.92 * Math.sin(a), c * 0.075, 6)
  }
  return [
    dotRing(c, c, c * 0.51, 36, c * 0.013),
    petals(c, c, c * 0.56, c * 0.8, c * 0.062, 16) + dotRing(c, c, c * 0.7, 16, c * 0.018, Math.PI / 16),
    dotRing(c, c, c * 0.86, 16, c * 0.026, Math.PI / 16) + outer,
  ]
}

/** Dlaždica pásu: veľký kvet, malé kvety a bodky. Šírka = 0,75·výšky, dá sa opakovať. */
export const bandTileWidth = (h: number) => h * 0.75
export function bandTile(h: number) {
  const s = bandTileWidth(h)
  let d = flower(0, h / 2, s * 0.42, 10) + flower(s, h / 2, s * 0.42, 10)
  d += flower(s / 2, h * 0.14, s * 0.2, 6) + flower(s / 2, h * 0.86, s * 0.2, 6)
  d += dotRing(s / 2, h / 2, s * 0.1, 6, s * 0.022) + dot(s / 2, h / 2, s * 0.035)
  for (let i = 0; i < 6; i++) for (const y of [h * 0.028, h * 0.972]) d += dot((s * (i + 0.5)) / 6, y, h * 0.023)
  return d
}

/** Stupeň potlače kraja podľa percent: 0 nič, 1–14 bodky, 15–34 kvietky, 35–69 kvety, 70+ plná potlač. */
export const printLevel = (pct: number) => (pct <= 0 ? 0 : pct < 15 ? 1 : pct < 35 ? 2 : pct < 70 ? 3 : 4)
export const PRINT_FILL = {
  light: ['#F6F8FD', '#B4C3E9', '#6A82CB', '#2F479B', '#1B2C6B'],
  dark: ['#1F2B5C', '#2F4183', '#455CAB', '#6C86D6', '#A9BCF5'],
} as const
export const PRINT_INK = { light: '#FFFFFF', dark: '#0D1633' } as const
export const PRINT_LEGEND = ['1 – 14 %', '15 – 34 %', '35 – 69 %', '70 % a viac']

/** Dlaždica vzoru pre stupeň 1–4. */
export function printTile(level: number, scale = 1): { size: number; d: string } {
  if (level === 1) {
    const s = 9 * scale
    return { size: s, d: dot(s / 4, s / 4, 0.8 * scale) + dot((3 * s) / 4, (3 * s) / 4, 0.8 * scale) }
  }
  const s = 26 * scale
  const corners: [number, number][] = [[0, 0], [s, 0], [0, s], [s, s]]
  if (level === 2) {
    const mids: [number, number][] = [[s / 2, 0], [s / 2, s], [0, s / 2], [s, s / 2]]
    return { size: s, d: flower(s / 2, s / 2, s * 0.27, 6) + [...corners, ...mids].map(([x, y]) => dot(x, y, 1.15 * scale)).join('') }
  }
  let d = flower(s / 2, s / 2, s * 0.43, 8) + corners.map(([x, y]) => flower(x, y, s * 0.2, 5)).join('')
  if (level === 4) d += dotRing(s / 2, s / 2, s * 0.5, 16, 0.55 * scale)
  return { size: s, d }
}
