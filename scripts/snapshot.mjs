// Záloha katalógu do public/data (app.json, regions.json, details.json).
// Appka ju použije, keď Supabase neodpovedá – bezplatný projekt sa po týždni bez návštev uspí.
// Spúšťa sa pri každom builde. Keď databáza neodpovie, ostane posledná uložená verzia.
import fs from 'node:fs'

const URL_ = process.env.VITE_SUPABASE_URL || 'https://lupzgtmvdaxjfcdbqenb.supabase.co'
const KEY = process.env.VITE_SUPABASE_KEY || 'sb_publishable_z6IdMhxBLCxnj1V6jDnVVw_PZgjyx-_'
const OUT = 'public/data'
const PAGE = 500

async function get(path, init) {
  const r = await fetch(`${URL_}/rest/v1/${path}`, { ...init, headers: { apikey: KEY, 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(15000) })
  if (!r.ok) throw new Error(`${path}: HTTP ${r.status}`)
  return r.json()
}
const rpc = (name) => get(`rpc/${name}`, { method: 'POST', body: '{}' })

async function details() {
  const cols = ['description', 'wikidata', 'osm_ref', 'opening_hours', 'fee', 'website', 'phone']
  const res = {}
  for (let from = 0; ; from += PAGE) {
    const rows = await get(`places?select=id,${cols.join(',')}&order=id&limit=${PAGE}&offset=${from}`)
    for (const { id, ...d } of rows) res[id] = Object.fromEntries(Object.entries(d).filter(([, v]) => v !== null))
    if (rows.length < PAGE) return res
  }
}

try {
  const [app, regions, det] = await Promise.all([rpc('app_data'), rpc('regions_geojson'), details()])
  // neúplné dáta by prepísali dobrú zálohu
  const old = fs.existsSync(`${OUT}/app.json`) ? JSON.parse(fs.readFileSync(`${OUT}/app.json`, 'utf8')).places.length : 0
  if (app.places.length < old * 0.9 || Object.keys(det).length < app.places.length || !regions.features?.length) throw new Error('neúplné dáta')
  fs.mkdirSync(OUT, { recursive: true })
  for (const [name, d] of Object.entries({ app, regions, details: det })) fs.writeFileSync(`${OUT}/${name}.json`, JSON.stringify(d))
  console.log(`záloha katalógu: ${app.places.length} miest`)
} catch (e) {
  console.warn(`záloha katalógu: ostáva posledná verzia (${e.message})`)
}
