import { useState } from 'react'
import { fmtDate, today } from '../lib/data'
import { useStore } from '../lib/store'

/** „Kedy si tu bol?“ – jedno ťuknutie stačí, presný deň netreba vedieť. `compact` = bez voľby „V minulosti“. */
export function WhenPicker({ placeId, compact, onPicked }: { placeId: number; compact?: boolean; onPicked?: () => void }) {
  const { visits, setVisitWhen } = useStore()
  const [past, setPast] = useState(false)
  const v = visits.get(placeId)
  const now = today()
  const year = Number(now.slice(0, 4))
  if (!v) return null
  const set = (date: string | null, y: number | null = null) => {
    setPast(!date && !y)
    void setVisitWhen(placeId, { date, year: y })
    onPicked?.()
  }
  const other = !!v.date && v.date !== now
  return (
    <div className="when" role="group" aria-label="Kedy si tu bol?">
      <button className={v.date === now ? 'on' : ''} aria-pressed={v.date === now} onClick={() => set(now)}>
        Dnes
      </button>
      <button className={!v.date && v.year === year ? 'on' : ''} aria-pressed={!v.date && v.year === year} onClick={() => set(null, year)}>
        Tento rok
      </button>
      {!compact && (
        <button className={past || (!v.date && !!v.year && v.year < year) ? 'on' : ''} aria-pressed={past} onClick={() => set(null)}>
          V minulosti
        </button>
      )}
      <label className={other ? 'on' : ''}>
        {other ? fmtDate(v.date) : 'Vybrať deň'}
        <input
          type="date"
          value={v.date ?? ''}
          max={now}
          aria-label="Presný deň návštevy"
          onClick={(e) => {
            try {
              e.currentTarget.showPicker()
            } catch {
              /* starší prehliadač otvorí výber sám */
            }
          }}
          onChange={(e) => e.target.value && set(e.target.value)}
        />
      </label>
    </div>
  )
}
