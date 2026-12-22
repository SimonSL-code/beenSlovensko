// Fotky z Wikimedia Commons: obrázky zo sk článku, inak P18 z Wikidata.
export type Photo = { thumb: string; full: string; page: string; title: string; author: string; license: string }

const SKIP = /(\.svg|\.gif|\.tif|\.ogg|\.ogv|\.webm|\.pdf|flag|vlajka|coat_of_arms|erb|znak_|map|mapa|locator|location|logo|icon|ikon|symbol|wiki|disambig|commons|puzzle|stub|signature|podpis|diagram|schema|plan_|pôdorys|podorys)/i
const cache = new Map<string, Promise<Photo[]>>()

function strip(html: string | undefined) {
  if (!html) return ''
  const d = document.createElement('div')
  d.innerHTML = html
  return (d.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 80)
}

type II = { url: string; thumburl: string; width?: number; descriptionurl: string; extmetadata?: Record<string, { value: string }> }

function toPhoto(title: string, ii: II): Photo {
  const m = ii.extmetadata ?? {}
  return {
    thumb: ii.thumburl || ii.url,
    full: (ii.width ?? 0) > 1920 && /\/\d+px-/.test(ii.thumburl) ? ii.thumburl.replace(/\/\d+px-/, '/1920px-') : ii.url,
    page: ii.descriptionurl,
    title: strip(m.ObjectName?.value) || title.replace(/^(File|Súbor):/, '').replace(/\.[a-z]+$/i, '').replace(/_/g, ' '),
    author: strip(m.Artist?.value).replace(/^The original uploader was (.+?) at .*$/i, '$1') || 'neznámy autor',
    license: strip(m.LicenseShortName?.value) || '',
  }
}

async function fromArticle(wikiUrl: string): Promise<Photo[]> {
  const title = decodeURIComponent(wikiUrl.split('/wiki/')[1] ?? '')
  if (!title) return []
  const u =
    'https://sk.wikipedia.org/w/api.php?' +
    new URLSearchParams({
      action: 'query', format: 'json', origin: '*', redirects: '1', titles: title,
      generator: 'images', gimlimit: '30', prop: 'imageinfo', iiprop: 'url|size|extmetadata', iiurlwidth: '500',
      iiextmetadatafilter: 'Artist|LicenseShortName|ObjectName',
    })
  const r = await fetch(u).then((x) => x.json())
  const pages = Object.values(r?.query?.pages ?? {}) as { title: string; imageinfo?: II[] }[]
  return pages
    .filter((p) => p.imageinfo?.[0] && !SKIP.test(p.title) && /\.(jpe?g|png|webp)$/i.test(p.title))
    .map((p) => toPhoto(p.title, p.imageinfo![0]))
}

async function claim(qid: string, prop: string): Promise<string[]> {
  const c = await fetch(`https://www.wikidata.org/w/api.php?action=wbgetclaims&entity=${qid}&property=${prop}&format=json&origin=*`).then((x) => x.json())
  return (c?.claims?.[prop] ?? []).map((x: { mainsnak: { datavalue?: { value: string } } }) => x.mainsnak.datavalue?.value).filter(Boolean)
}

async function commonsQuery(params: Record<string, string>): Promise<Photo[]> {
  const u =
    'https://commons.wikimedia.org/w/api.php?' +
    new URLSearchParams({ action: 'query', format: 'json', origin: '*', prop: 'imageinfo', iiprop: 'url|size|extmetadata', iiurlwidth: '500', iiextmetadatafilter: 'Artist|LicenseShortName|ObjectName', ...params })
  const r = await fetch(u).then((x) => x.json())
  const pages = Object.values(r?.query?.pages ?? {}) as { title: string; index?: number; imageinfo?: II[] }[]
  return pages
    .filter((p) => p.imageinfo?.[0] && !SKIP.test(p.title) && /\.(jpe?g|png|webp)$/i.test(p.title))
    .sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
    .map((p) => toPhoto(p.title, p.imageinfo![0]))
}

async function fromWikidata(qid: string): Promise<Photo[]> {
  const [p18, p373] = await Promise.all([claim(qid, 'P18'), claim(qid, 'P373')])
  const [main, cat] = await Promise.all([
    p18.length ? commonsQuery({ titles: p18.map((f) => 'File:' + f).join('|') }) : Promise.resolve([]),
    p373.length ? commonsQuery({ generator: 'categorymembers', gcmtitle: 'Category:' + p373[0], gcmtype: 'file', gcmlimit: '24' }) : Promise.resolve([]),
  ])
  return [...main, ...cat]
}

const GENERIC = new Set(['hrad', 'hradu', 'zamok', 'kastiel', 'jaskyna', 'vodopad', 'kostol', 'chram', 'svateho', 'svatej', 'drevene', 'dreveny', 'rozhladna', 'kupele', 'prales', 'tajch', 'mesto', 'castle'])
function stems(s: string) {
  return s
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .split(/[^a-z]+/)
    .filter((w) => w.length >= 4 && !GENERIC.has(w))
    .map((w) => w.slice(0, 4))
}

export function loadPhotos(wikiUrl: string | null, qid: string | null, name: string, obec: string | null): Promise<Photo[]> {
  const key = (wikiUrl ?? '') + '|' + (qid ?? '')
  let p = cache.get(key)
  if (!p) {
    p = (async () => {
      const [a, b] = await Promise.all([wikiUrl ? fromArticle(wikiUrl).catch(() => []) : [], qid ? fromWikidata(qid).catch(() => []) : []])
      // z článku len obrázky, ktorých názov súvisí s miestom (bez navigačných šablón)
      const st = new Set([...stems(name), ...stems(obec ?? '')])
      const fromArt = a.filter((x) => stems(x.page.split('/').pop() ?? '').some((w) => st.has(w)))
      const seen = new Set<string>()
      return [...b, ...fromArt].filter((x) => (seen.has(x.full) ? false : (seen.add(x.full), true))).slice(0, 12)
    })()
    cache.set(key, p)
  }
  return p
}
