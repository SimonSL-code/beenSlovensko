import type { Session } from '@supabase/supabase-js'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { cachedAppData, loadAppData, today, type AppData } from './data'
import { sb } from './supabase'

export type Visit = { date: string | null }
export type Visits = Map<number, Visit>
export type Profile = { id: string; username: string; display_name: string | null; is_public: boolean }

type Store = {
  data: AppData | null
  dataError: string | null
  session: Session | null
  profile: Profile | null
  visits: Visits
  version: number
  toggleVisit: (placeId: number) => Promise<void>
  setVisitDate: (placeId: number, date: string | null) => Promise<void>
  updateProfile: (p: Partial<Pick<Profile, 'username' | 'display_name' | 'is_public'>>) => Promise<string | null>
  signOut: () => Promise<void>
  toast: (msg: string) => void
  toastMsg: string | null
}

const Ctx = createContext<Store | null>(null)
const GUEST_KEY = 'bs-guest-visits'

function readGuest(): Visits {
  try {
    const arr = JSON.parse(localStorage.getItem(GUEST_KEY) || '[]') as [number, string | null][]
    return new Map(arr.map(([id, d]) => [id, { date: d }]))
  } catch {
    return new Map()
  }
}
function writeGuest(v: Visits) {
  localStorage.setItem(GUEST_KEY, JSON.stringify([...v].map(([id, x]) => [id, x.date])))
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<AppData | null>(() => cachedAppData())
  const [dataError, setDataError] = useState<string | null>(null)
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [visits, setVisits] = useState<Visits>(() => readGuest())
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

  // po prihlásení: načítaj profil + návštevy, prenes návštevy z režimu hosťa
  useEffect(() => {
    if (!userId) {
      setProfile(null)
      setVisits(readGuest())
      setVersion((v) => v + 1)
      return
    }
    let alive = true
    ;(async () => {
      const guest = readGuest()
      if (guest.size) {
        const rows = [...guest].map(([place_id, v]) => ({ user_id: userId, place_id, visited_on: v.date }))
        const { error } = await sb.from('visits').upsert(rows, { onConflict: 'user_id,place_id', ignoreDuplicates: true })
        if (!error) localStorage.removeItem(GUEST_KEY)
      }
      const [{ data: prof }, { data: rows }] = await Promise.all([
        sb.from('profiles').select('id,username,display_name,is_public').eq('id', userId).maybeSingle(),
        sb.from('visits').select('place_id,visited_on').eq('user_id', userId),
      ])
      if (!alive) return
      setProfile(prof as Profile | null)
      setVisits(new Map((rows ?? []).map((r) => [r.place_id as number, { date: r.visited_on as string | null }])))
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
      next.set(placeId, { date })
      commit(next)
      if (userId) {
        const { error } = await sb.from('visits').upsert({ user_id: userId, place_id: placeId, visited_on: date })
        if (error) toast('Nepodarilo sa uložiť dátum')
      }
    },
    [visits, commit, userId, toast],
  )

  const updateProfile = useCallback(
    async (p: Partial<Pick<Profile, 'username' | 'display_name' | 'is_public'>>) => {
      if (!userId) return 'Nie si prihlásený'
      const { data: row, error } = await sb.from('profiles').update(p).eq('id', userId).select('id,username,display_name,is_public').single()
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
    () => ({ data, dataError, session, profile, visits, version, toggleVisit, setVisitDate, updateProfile, signOut, toast, toastMsg }),
    [data, dataError, session, profile, visits, version, toggleVisit, setVisitDate, updateProfile, signOut, toast, toastMsg],
  )
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useStore() {
  const s = useContext(Ctx)
  if (!s) throw new Error('StoreProvider chýba')
  return s
}
