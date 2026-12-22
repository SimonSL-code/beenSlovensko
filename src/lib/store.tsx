import type { Session } from '@supabase/supabase-js'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { computeBadges } from './badges'
import { cachedAppData, loadAppData, localDay, MILESTONES, today, type AppData } from './data'
import { sb } from './supabase'

/** date = presný deň; year = známy len rok; legacy = dátum zapísala stará verzia sama v deň odškrtnutia. */
export type Visit = { date: string | null; year?: number | null; verified?: boolean; legacy?: boolean }
export type Visits = Map<number, Visit>
/** Čo sa má osláviť po odškrtnutí. */
export type Celebration = { placeId: number; count: number; milestone: number | null; badges: string[]; challenges: string[] }
export type Toast = { msg: string; action?: { label: string; run: () => void } }
export type Profile = { id: string; username: string; display_name: string | null; is_public: boolean; is_admin?: boolean }

type Store = {
  data: AppData | null
  dataError: string | null
  session: Session | null
  profile: Profile | null
  visits: Visits
  version: number
  wishlist: Set<number>
  toggleWish: (placeId: number) => Promise<void>
  checkIn: (placeId: number) => Promise<void>
  refreshData: () => Promise<void>
  importVisits: (rows: { id: number; date: string | null }[]) => Promise<number>
  /** `quiet` = odškrtnutie zo zoznamu: celá oslava príde len pri míľniku, odznaku alebo výzve. */
  toggleVisit: (placeId: number, quiet?: boolean) => Promise<void>
  setVisitWhen: (placeId: number, when: { date: string | null; year?: number | null }) => Promise<void>
  setVisitYears: (rows: { id: number; year: number | null }[]) => Promise<boolean>
  celebration: Celebration | null
  endCelebration: () => void
  justAdded: number | null
  clearJustAdded: () => void
  updateProfile: (p: Partial<Pick<Profile, 'username' | 'display_name' | 'is_public'>>) => Promise<string | null>
  signOut: () => Promise<void>
  toast: (msg: string, action?: Toast['action']) => void
  toastMsg: Toast | null
}

const Ctx = createContext<Store | null>(null)
const GUEST_KEY = 'bs-guest-visits'
const WISH_KEY = 'bs-guest-wish'

// Do tejto chvíle appka pri odškrtnutí sama zapísala dnešný deň. Taký dátum nehovorí, kedy tam človek naozaj bol.
const LEGACY_UNTIL = '2026-12-22T12:00:00Z'
const LAUNCH_DAY = '2026-12-07'

type Row = { place_id: number; visited_on: string | null; visited_year: number | null; verified: boolean; created_at: string }
function fromRow(r: Row): Visit {
  const legacy = !r.verified && !!r.visited_on && Date.parse(r.created_at) < Date.parse(LEGACY_UNTIL) && r.visited_on === localDay(new Date(r.created_at))
  return { date: legacy ? null : r.visited_on, year: r.visited_on ? null : r.visited_year, verified: r.verified, legacy }
}

function readGuest(): Visits {
  try {
    const arr = JSON.parse(localStorage.getItem(GUEST_KEY) || '[]') as [number, string | null, boolean?, (number | null)?][]
    return new Map(
      arr.map((row) => {
        const [id, d, ver, year] = row
        const legacy = row.length < 4 && !ver && !!d && d >= LAUNCH_DAY
        return [id, { date: legacy ? null : d, year: year ?? null, verified: !!ver, legacy }]
      }),
    )
  } catch {
    return new Map()
  }
}
function writeGuest(v: Visits) {
  localStorage.setItem(GUEST_KEY, JSON.stringify([...v].map(([id, x]) => [id, x.date, !!x.verified, x.year ?? null])))
}
function readWish(): Set<number> {
  try {
    return new Set(JSON.parse(localStorage.getItem(WISH_KEY) || '[]') as number[])
  } catch {
    return new Set()
  }
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<AppData | null>(() => cachedAppData())
  const [dataError, setDataError] = useState<string | null>(null)
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [visits, setVisits] = useState<Visits>(() => readGuest())
  const [wishlist, setWishlist] = useState<Set<number>>(() => readWish())
  const [version, setVersion] = useState(0)
  const [toastMsg, setToastMsg] = useState<Toast | null>(null)
  const [celebration, setCelebration] = useState<Celebration | null>(null)
  const [justAdded, setJustAdded] = useState<number | null>(null)
  const toastTimer = useRef<number | undefined>(undefined)
  const userId = session?.user.id ?? null

  const toast = useCallback((msg: string, action?: Toast['action']) => {
    setToastMsg({ msg, action })
    window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToastMsg(null), action ? 6000 : 2800)
  }, [])
  const endCelebration = useCallback(() => setCelebration(null), [])
  const clearJustAdded = useCallback(() => setJustAdded(null), [])

  useEffect(() => {
    loadAppData().then(setData).catch((e) => setDataError(String(e?.message ?? e)))
  }, [])

  useEffect(() => {
    sb.auth.getSession().then(({ data }) => setSession(data.session))
    const { data: sub } = sb.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => sub.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!userId) {
      setProfile(null)
      setVisits(readGuest())
      setWishlist(readWish())
      setVersion((v) => v + 1)
      return
    }
    let alive = true
    ;(async () => {
      const guest = readGuest()
      if (guest.size) {
        const rows = [...guest].map(([place_id, v]) => ({ user_id: userId, place_id, visited_on: v.date, visited_year: v.date ? null : (v.year ?? null), verified: !!v.verified }))
        const { error } = await sb.from('visits').upsert(rows, { onConflict: 'user_id,place_id', ignoreDuplicates: true })
        if (!error) localStorage.removeItem(GUEST_KEY)
      }
      const gw = readWish()
      if (gw.size) {
        const { error } = await sb.from('wishlist').upsert([...gw].map((place_id) => ({ user_id: userId, place_id })), { onConflict: 'user_id,place_id', ignoreDuplicates: true })
        if (!error) localStorage.removeItem(WISH_KEY)
      }
      const [{ data: prof }, { data: rows }, { data: wrows }] = await Promise.all([
        sb.from('profiles').select('id,username,display_name,is_public,is_admin').eq('id', userId).maybeSingle(),
        sb.from('visits').select('place_id,visited_on,visited_year,verified,created_at').eq('user_id', userId),
        sb.from('wishlist').select('place_id').eq('user_id', userId),
      ])
      if (!alive) return
      setProfile(prof as Profile | null)
      setVisits(new Map(((rows ?? []) as Row[]).map((r) => [r.place_id, fromRow(r)])))
      setWishlist(new Set((wrows ?? []).map((r) => r.place_id as number)))
      setVersion((v) => v + 1)
      if (guest.size) toast(`Prenesené návštevy z tohto zariadenia: ${guest.size}`)
    })()
    return () => {
      alive = false
    }
  }, [userId, toast])

  const commit = useCallback(
    (next: Visits) => {
      setVisits(next)
      setVersion((v) => v + 1)
      if (!userId) writeGuest(next)
    },
    [userId],
  )

  /** Spočíta, čo nová návšteva odomkla. */
  const rewards = useCallback(
    (before: Visits, after: Visits, placeId: number): Celebration | null => {
      if (!data) return null
      const mainCount = (v: Visits) => data.places.filter((p) => p.tier === 'main' && v.has(p.id)).length
      const [n0, n1] = [mainCount(before), mainCount(after)]
      const had = new Set(computeBadges(data, before).filter((b) => b.got).map((b) => b.id))
      return {
        placeId,
        count: n1,
        milestone: MILESTONES.find((m) => n0 < m && n1 >= m) ?? null,
        badges: computeBadges(data, after).filter((b) => b.got && !had.has(b.id)).map((b) => b.id),
        challenges: data.challenges.filter((c) => c.places.includes(placeId) && c.places.every((id) => after.has(id))).map((c) => c.id),
      }
    },
    [data],
  )

  // Zápisy idú za sebou. Keby sa odškrtnutie a hneď vybraný dátum predbehli, dátum by sa stratil.
  const queue = useRef<Promise<unknown>>(Promise.resolve())
  const enqueue = useCallback(
    (write: () => PromiseLike<{ error: unknown }>) => {
      const p = queue.current.then(async () => {
        const { error } = await write()
        if (error) toast('Nepodarilo sa uložiť, skús znova')
        return !error
      })
      queue.current = p.catch(() => {})
      return p
    },
    [toast],
  )

  const saveVisit = useCallback(
    async (placeId: number, v: Visit) => {
      if (!userId) return true
      return enqueue(() =>
        sb.from('visits').upsert({ user_id: userId, place_id: placeId, visited_on: v.date, visited_year: v.date ? null : (v.year ?? null), verified: !!v.verified }),
      )
    },
    [userId, enqueue],
  )

  const visitsRef = useRef(visits)
  visitsRef.current = visits

  const toggleVisit = useCallback(
    async (placeId: number, quiet = false) => {
      const prev = visits.get(placeId)
      const next = new Map(visits)
      if (prev) {
        next.delete(placeId)
        commit(next)
        setJustAdded(null)
        const name = data?.byId.get(placeId)?.name ?? 'Miesto'
        toast(`${name}: návšteva zrušená`, {
          label: 'Vrátiť',
          run: () => {
            const back = new Map(visitsRef.current)
            back.set(placeId, prev)
            commit(back)
            void saveVisit(placeId, prev)
            setToastMsg(null)
          },
        })
        if (userId) await enqueue(() => sb.from('visits').delete().eq('user_id', userId).eq('place_id', placeId))
        return
      }
      const v: Visit = { date: null, year: null }
      next.set(placeId, v)
      commit(next)
      setToastMsg(null)
      const won = rewards(visits, next, placeId)
      if (won && (!quiet || won.milestone || won.badges.length || won.challenges.length)) {
        setJustAdded(null)
        setCelebration(won)
      } else setJustAdded(placeId)
      await saveVisit(placeId, v)
    },
    [visits, commit, userId, toast, data, rewards, saveVisit, enqueue],
  )

  const setVisitWhen = useCallback(
    async (placeId: number, when: { date: string | null; year?: number | null }) => {
      const next = new Map(visits)
      const v: Visit = { ...next.get(placeId), date: when.date, year: when.date ? null : (when.year ?? null), legacy: false }
      next.set(placeId, v)
      commit(next)
      await saveVisit(placeId, v)
    },
    [visits, commit, saveVisit],
  )

  const setVisitYears = useCallback(
    async (rows: { id: number; year: number | null }[]) => {
      if (!rows.length) return true
      const next = new Map(visits)
      for (const { id, year } of rows) {
        const v = next.get(id)
        if (v) next.set(id, { ...v, date: null, year, legacy: false })
      }
      commit(next)
      if (!userId) return true
      return enqueue(() =>
        sb.from('visits').upsert(
          rows.map(({ id, year }) => ({ user_id: userId, place_id: id, visited_on: null, visited_year: year, verified: !!next.get(id)?.verified })),
          { onConflict: 'user_id,place_id' },
        ),
      )
    },
    [visits, commit, userId, enqueue],
  )

  const checkIn = useCallback(
    async (placeId: number) => {
      const next = new Map(visits)
      const prev = next.get(placeId)
      const d = prev?.date ?? today()
      next.set(placeId, { date: d, verified: true })
      commit(next)
      if (wishlist.has(placeId)) {
        const w = new Set(wishlist)
        w.delete(placeId)
        setWishlist(w)
        if (userId) void sb.from('wishlist').delete().eq('user_id', userId).eq('place_id', placeId)
        else localStorage.setItem(WISH_KEY, JSON.stringify([...w]))
      }
      const v: Visit = { date: d, year: null, verified: true }
      if (!(await saveVisit(placeId, v))) return
      if (prev) toast('Návšteva je overená polohou')
      else setCelebration(rewards(visits, next, placeId))
    },
    [visits, wishlist, commit, userId, toast, saveVisit, rewards],
  )

  const toggleWish = useCallback(
    async (placeId: number) => {
      const w = new Set(wishlist)
      const add = !w.has(placeId)
      if (add) w.add(placeId)
      else w.delete(placeId)
      setWishlist(w)
      if (!userId) return localStorage.setItem(WISH_KEY, JSON.stringify([...w]))
      const { error } = add
        ? await sb.from('wishlist').upsert({ user_id: userId, place_id: placeId })
        : await sb.from('wishlist').delete().eq('user_id', userId).eq('place_id', placeId)
      if (error) toast('Nepodarilo sa uložiť')
    },
    [wishlist, userId, toast],
  )

  const importVisits = useCallback(
    async (rows: { id: number; date: string | null }[]) => {
      const fresh = rows.filter((r) => !visits.has(r.id))
      if (!fresh.length) return 0
      const next = new Map(visits)
      for (const r of fresh) next.set(r.id, { date: r.date, year: null })
      commit(next)
      if (userId) {
        const { error } = await sb.from('visits').upsert(
          fresh.map((r) => ({ user_id: userId, place_id: r.id, visited_on: r.date })),
          { onConflict: 'user_id,place_id', ignoreDuplicates: true },
        )
        if (error) toast('Nepodarilo sa uložiť, skús znova')
      }
      return fresh.length
    },
    [visits, commit, userId, toast],
  )

  const refreshData = useCallback(async () => {
    const d = await loadAppData()
    setData(d)
  }, [])

  const updateProfile = useCallback(
    async (p: Partial<Pick<Profile, 'username' | 'display_name' | 'is_public'>>) => {
      if (!userId) return 'Nie si prihlásený'
      const { data: row, error } = await sb.from('profiles').update(p).eq('id', userId).select('id,username,display_name,is_public,is_admin').single()
      if (error) return error.code === '23505' ? 'Toto meno už niekto má' : error.code === '23514' ? 'Meno: 3–30 znakov, malé písmená, čísla, . _ -' : error.message
      setProfile(row as Profile)
      return null
    },
    [userId],
  )

  const signOut = useCallback(async () => {
    await sb.auth.signOut()
  }, [])

  const value = useMemo<Store>(
    () => ({ data, dataError, session, profile, visits, version, wishlist, toggleWish, checkIn, refreshData, importVisits, toggleVisit, setVisitWhen, setVisitYears, celebration, endCelebration, justAdded, clearJustAdded, updateProfile, signOut, toast, toastMsg }),
    [data, dataError, session, profile, visits, version, wishlist, toggleWish, checkIn, refreshData, importVisits, toggleVisit, setVisitWhen, setVisitYears, celebration, endCelebration, justAdded, clearJustAdded, updateProfile, signOut, toast, toastMsg],
  )
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useStore() {
  const s = useContext(Ctx)
  if (!s) throw new Error('StoreProvider chýba')
  return s
}
