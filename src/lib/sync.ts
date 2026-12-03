import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js'
import { db, getMeta, onLocalChange, setMeta, SYNCED_TABLES, type Base, type SyncedTable } from './db'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const supabase: SupabaseClient | null = url && key ? createClient(url, key) : null
export const syncAvailable = !!supabase

export interface SyncState {
  user: User | null
  syncing: boolean
  lastSync: number | null
  error: string | null
}

let state: SyncState = { user: null, syncing: false, lastSync: null, error: null }
const subs = new Set<(s: SyncState) => void>()
const set = (patch: Partial<SyncState>) => {
  state = { ...state, ...patch }
  subs.forEach((f) => f(state))
}
export const getSyncState = () => state
export const subscribeSync = (f: (s: SyncState) => void) => {
  subs.add(f)
  return () => {
    subs.delete(f)
  }
}

interface Row {
  id: string
  tbl: SyncedTable
  data: Base
  updated_at: number
  server_updated_at?: string
}

const CURSOR = 'syncCursor'
const PAGE = 1000

async function push() {
  for (const name of SYNCED_TABLES) {
    const table = db[name] as unknown as import('dexie').Table<Base, string>
    const dirty = await table.where('dirty').equals(1).toArray()
    for (let i = 0; i < dirty.length; i += 500) {
      const chunk = dirty.slice(i, i + 500)
      const rows: Row[] = chunk.map(({ dirty: _d, ...data }) => ({ id: data.id, tbl: name, data, updated_at: data.updatedAt }))
      const { error } = await supabase!.from('records').upsert(rows, { onConflict: 'user_id,tbl,id' })
      if (error) throw error
      // Clear the dirty flag only if the record wasn't changed again meanwhile.
      await db.transaction('rw', table, async () => {
        for (const r of chunk) {
          const cur = await table.get(r.id)
          if (cur && cur.updatedAt === r.updatedAt) await table.put({ ...cur, dirty: 0 })
        }
      })
    }
  }
}

async function pull() {
  const cursor = await getMeta<string | null>(CURSOR, null)
  // Small overlap guards against rows committed slightly out of order; re-applying is harmless.
  const since = cursor ? new Date(new Date(cursor).getTime() - 10_000).toISOString() : '1970-01-01T00:00:00Z'
  let maxSeen = cursor
  for (let page = 0; ; page++) {
    const { data, error } = await supabase!
      .from('records')
      .select('id,tbl,data,updated_at,server_updated_at')
      .gt('server_updated_at', since)
      .order('server_updated_at', { ascending: true })
      .range(page * PAGE, page * PAGE + PAGE - 1)
    if (error) throw error
    const rows = (data ?? []) as Row[]
    for (const row of rows) {
      if (!SYNCED_TABLES.includes(row.tbl)) continue
      const table = db[row.tbl] as unknown as import('dexie').Table<Base, string>
      const local = await table.get(row.id)
      if (!local || row.updated_at >= local.updatedAt) {
        await table.put({ ...row.data, dirty: 0 })
      }
      if (row.server_updated_at && (!maxSeen || row.server_updated_at > maxSeen)) maxSeen = row.server_updated_at
    }
    if (rows.length < PAGE) break
  }
  if (maxSeen) await setMeta(CURSOR, maxSeen)
}

let running: Promise<void> | null = null
let again = false

export async function syncNow(): Promise<void> {
  if (!supabase || !state.user || !navigator.onLine) return
  if (running) {
    again = true
    return running
  }
  running = (async () => {
    set({ syncing: true, error: null })
    try {
      do {
        again = false
        // Pull first so a fresh device adopts existing cloud data before pushing its defaults.
        await pull()
        await push()
      } while (again)
      set({ lastSync: Date.now() })
    } catch (e) {
      set({ error: e instanceof Error ? e.message : String(e) })
    } finally {
      set({ syncing: false })
      running = null
    }
  })()
  return running
}

let timer: ReturnType<typeof setTimeout> | undefined
const soon = () => {
  clearTimeout(timer)
  timer = setTimeout(syncNow, 2000)
}

export async function initSync() {
  if (!supabase) return
  const { data } = await supabase.auth.getSession()
  set({ user: data.session?.user ?? null })
  supabase.auth.onAuthStateChange((_evt, session) => {
    const prev = state.user?.id
    set({ user: session?.user ?? null })
    if (session?.user && session.user.id !== prev) syncNow()
  })
  onLocalChange(soon)
  window.addEventListener('online', () => syncNow())
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') syncNow()
  })
  setInterval(syncNow, 60_000)
  syncNow()
}

export async function signIn(email: string, password: string) {
  const { error } = await supabase!.auth.signInWithPassword({ email, password })
  if (error) throw error
}
export async function signUp(email: string, password: string) {
  const { data, error } = await supabase!.auth.signUp({
    email,
    password,
    options: { emailRedirectTo: location.origin + location.pathname },
  })
  if (error) throw error
  return !data.session // true = must confirm email first
}
export async function signOut() {
  await supabase!.auth.signOut()
}
/** After a local reset, re-download everything from the cloud. */
export async function resetCursor() {
  await setMeta(CURSOR, null)
}
