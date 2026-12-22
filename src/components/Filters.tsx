import type { AppData } from '../lib/data'
import { useDialog } from '../lib/hooks'
import { CatIcon, Icon } from './Icon'
import { BASES, type BaseName } from './MapView'

export type Show = 'all' | 'done' | 'todo' | 'wish'
export type Sort = 'known' | 'name' | 'near'
export type Filters = { cats: string[]; region: number; bonus: boolean; show: Show; q: string; sort: Sort }

function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const box = useDialog(onClose)
  return (
    <div className="dialog-back" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={box} className="dialog" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1}>
        <div className="dialog-head">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Zavrieť">
            <Icon name="close" />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

export function FiltersDialog({ data, f, setF, count, onClose }: { data: AppData; f: Filters; setF: (f: Filters) => void; count: number; onClose: () => void }) {
  const toggle = (id: string) => setF({ ...f, cats: f.cats.includes(id) ? f.cats.filter((c) => c !== id) : [...f.cats, id] })
  return (
    <Dialog title="Filtre" onClose={onClose}>
      <div role="group" aria-label="Kategórie" className="cat-grid">
        {data.categories.map((c) => (
          <button key={c.id} className={'cat-pick' + (f.cats.includes(c.id) ? ' on' : '')} aria-pressed={f.cats.includes(c.id)} onClick={() => toggle(c.id)}>
            <CatIcon cat={c.id} size={22} />
            {c.name}
          </button>
        ))}
      </div>
      <label>
        <h3>Kraj</h3>
        <select value={f.region} onChange={(e) => setF({ ...f, region: Number(e.target.value) })}>
          <option value={0}>Celé Slovensko</option>
          {data.regions.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>
      </label>
      <label className="switch">
        <input type="checkbox" checked={f.bonus} onChange={(e) => setF({ ...f, bonus: e.target.checked })} />
        <span>Ukázať aj menej známe bonusové miesta ({data.places.filter((p) => p.tier === 'bonus').length})</span>
      </label>
      <div className="dialog-foot">
        <button className="btn btn-ghost" onClick={() => setF({ ...f, cats: [], region: 0, bonus: false, show: 'all' })}>
          Zrušiť filtre
        </button>
        <button className="btn btn-primary" onClick={onClose}>
          Ukázať {count}
        </button>
      </div>
    </Dialog>
  )
}

export type MapOpts = { regions: boolean; cluster: boolean; base: BaseName }
export function LayersDialog({ o, setO, onClose }: { o: MapOpts; setO: (o: MapOpts) => void; onClose: () => void }) {
  return (
    <Dialog title="Mapa" onClose={onClose}>
      <div>
        <h3>Podklad po priblížení</h3>
        <div className="cat-grid" role="radiogroup" aria-label="Podklad po priblížení">
          {BASES.map((b) => (
            <button key={b} role="radio" aria-checked={o.base === b} className={'cat-pick' + (o.base === b ? ' on' : '')} onClick={() => setO({ ...o, base: b })}>
              {b}
            </button>
          ))}
        </div>
      </div>
      <label className="switch">
        <input type="checkbox" checked={o.regions} onChange={(e) => setO({ ...o, regions: e.target.checked })} />
        <span>Vyfarbiť kraje podľa pokroku</span>
      </label>
      <label className="switch">
        <input type="checkbox" checked={o.cluster} onChange={(e) => setO({ ...o, cluster: e.target.checked })} />
        <span>Spájať blízke miesta do zhlukov</span>
      </label>
    </Dialog>
  )
}
