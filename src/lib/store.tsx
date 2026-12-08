import type { Session } from '@supabase/supabase-js'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { cachedAppData, loadAppData, today, type AppData } from './data'
import { sb } from './supabase'

export type Visit = { date: string | null; verified?: boolean }
export type Visits = Map<number, Visit>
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
  toggleVisit: (placeId: number) => Promise<void>
  setVisitDate: (placeId: number, date: string | null) => Promise<void>
  updateProfile: (p: Partial<Pick<Profile, 'username' | 'display_name' | 'is_public'>>) => Promise<string | null>
  signOut: () => Promise<void>
  toast: (msg: string) => void
  toastMsg: string | null
}

const Ctx = createContext<Store | null>(null)
const GUEST_KEY = 'bs-guest-visits'
const WISH_KEY = 'bs-guest-wish'

function readGuest(): Visits {
  try {
    const arr = JSON.parse(localStorage.getItem(GUEST_KEY) || '[]') as [number, string | null, boolean?][]
    return new Map(arr.map(([id, d, ver]) => [id, { date: d, verified: !!ver }]))
  } catch {
    return new Map()
  }
}
function writeGuest(v: Visits) {
  localStorage.setItem(GUEST_KEY, JSON.stringify([...v].map(([id, x]) => [id, x.date, !!x.verified])))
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
  const [toastMsg, setToastMsg] = useState<string | null>(null)
  const toastTimer = useRef<number | undefined>(undefined)
  const userId = session?.user.id ?? null

  const toast = useCallback((msg: string) => {
    setToastMsg(msg)
    window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToastMsg(null), 2600)
  }, [])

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
        const rows = [...guest].map(([place_id, v]) => ({ user_id: userId, place_id, visited_on: v.date, verified: !!v.verified }))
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
        sb.from('visits').select('place_id,visited_on,verified').eq('user_id', userId),
        sb.from('wishlist').select('place_id').eq('user_id', userId),
      ])
      if (!alive) return
      setProfile(prof as Profile | null)
      setVisits(new Map((rows ?? []).map((r) => [r.place_id as number, { date: r.visited_on as string | null, verified: !!r.verified }])))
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

  const toggleVisit = useCallback(
    async (placeId: number) => {
      const next = new Map(visits)
      if (next.has(placeId)) {
        next.delete(placeId)
        commit(next)
        if (userId) {
          const { error } = await sb.from('visits').delete().eq('user_id', userId).eq('place_id', placeId)
          if (error) toast('Nepodarilo sa uložiť – skús znova')
        }
      } else {
        const d = today()
        next.set(placeId, { date: d })
        commit(next)
        if (userId) {
          const { error } = await sb.from('visits').upsert({ user_id: userId, place_id: placeId, visited_on: d })
          if (error) toast('Nepodarilo sa uložiť – skús znova')
        }
      }
    },
    [visits, commit, userId, toast],
  )

  const setVisitDate = useCallback(
    async (placeId: number, date: string | null) => {
      const next = new Map(visits)
      next.set(placeId, { ...next.get(placeId), date })
      commit(next)
      if (userId) {
        const { error } = await sb.from('visits').upsert({ user_id: userId, place_id: placeId, visited_on: date })
        if (error) toast('Nepodarilo sa uložiť dátum')
      }
    },
    [visits, commit, userId, toast],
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
      if (userId) {
        const { error } = await sb.from('visits').upsert({ user_id: userId, place_id: placeId, visited_on: d, verified: true })
        if (error) return toast('Nepodarilo sa uložiť – skús znova')
      }
      toast('📍 Návšteva overená polohou')
    },
    [visits, wishlist, commit, userId, toast],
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
      for (const r of fresh) next.set(r.id, { date: r.date })
      commit(next)
      if (userId) {
        const { error } = await sb.from('visits').upsert(
          fresh.map((r) => ({ user_id: userId, place_id: r.id, visited_on: r.date })),
          { onConflict: 'user_id,place_id', ignoreDuplicates: true },
        )
        if (error) toast('Nepodarilo sa uložiť – skús znova')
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
    () => ({ data, dataError, session, profile, visits, version, wishlist, toggleWish, checkIn, refreshData, importVisits, toggleVisit, setVisitDate, updateProfile, signOut, toast, toastMsg }),
    [data, dataError, session, profile, visits, version, wishlist, toggleWish, checkIn, refreshData, importVisits, toggleVisit, setVisitDate, updateProfile, signOut, toast, toastMsg],
  )
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useStore() {
  const s = useContext(Ctx)
  if (!s) throw new Error('StoreProvider chýba')
  return s
}
