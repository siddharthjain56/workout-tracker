import Dexie, { type Table } from 'dexie'

/** Every synced record carries these fields (last-writer-wins sync). */
export interface Base {
  id: string
  updatedAt: number // ms epoch, set on every local change
  deleted?: 0 | 1 // soft delete so deletions sync
  dirty?: 0 | 1 // 1 = changed locally, not yet pushed
}

export type WorkoutType = 'push' | 'pull' | 'legs'
export type DayType = WorkoutType | 'rest'

export interface Exercise extends Base {
  name: string
  notes?: string
}

export interface Template extends Base {
  // id: PushA, PullA, LegsA, PushB, PullB, LegsB
  name: string
  type: WorkoutType
  exerciseIds: string[]
}

/** A manual override for one calendar date. id = 'yyyy-MM-dd'. */
export interface DayPlan extends Base {
  type: DayType
  templateId?: string
}

export interface Session extends Base {
  date: string // yyyy-MM-dd
  templateId: string
  exerciseIds: string[] // snapshot so later template edits don't change history
  remark?: string
  startedAt: number
  endedAt?: number
}

export interface SetEntry extends Base {
  sessionId: string
  exerciseId: string
  setNumber: number
  reps: number | null
  weightKg: number | null
  /** Drop-set continuation of this set, done straight after it at lower weight. */
  drops?: Drop[]
}

export interface Drop {
  id: string
  reps: number | null
  weightKg: number | null
}

/** id = `${sessionId}:${exerciseId}` */
export interface ExerciseRemark extends Base {
  sessionId: string
  exerciseId: string
  text: string
}

/** How a PR type is measured. */
export type PRKind = 'weight' | 'reps' | 'time' | 'distance' | 'number'

/** A thing you track PRs for: Bench, Pull-ups, 5k run, Plank… */
export interface PRType extends Base {
  name: string
  kind: PRKind
  unit?: string // label for kind 'number', e.g. "cal"
  lowerIsBetter?: boolean // e.g. a run time
  exerciseId?: string // weight PRs: suggest new bests from logged sets of this exercise
  order: number
}

/** A personal record entered by hand (or saved from a logged set). */
export interface PR extends Base {
  lift: string // PRType id
  weightKg?: number // kind 'weight'
  reps?: number // kind 'weight': reps at that weight
  value?: number // other kinds: reps, time (seconds), distance (km) or number
  date: string // yyyy-MM-dd
  note?: string
}

/** Single synced record, id = 'main'. */
export interface Settings extends Base {
  rotationStart: string // yyyy-MM-dd: first day of the Push A → Legs B rotation
  sundayRest: boolean
}

export interface Meta {
  key: string
  value: unknown
}

export const SYNCED_TABLES = ['exercises', 'templates', 'dayPlans', 'sessions', 'sets', 'remarks', 'settings', 'prs', 'prTypes'] as const
export type SyncedTable = (typeof SYNCED_TABLES)[number]

class WorkoutDB extends Dexie {
  exercises!: Table<Exercise, string>
  templates!: Table<Template, string>
  dayPlans!: Table<DayPlan, string>
  sessions!: Table<Session, string>
  sets!: Table<SetEntry, string>
  remarks!: Table<ExerciseRemark, string>
  settings!: Table<Settings, string>
  prs!: Table<PR, string>
  prTypes!: Table<PRType, string>
  meta!: Table<Meta, string>

  constructor() {
    super('workout-tracker')
    this.version(1).stores({
      exercises: 'id, name, dirty',
      templates: 'id, type, dirty',
      dayPlans: 'id, dirty',
      sessions: 'id, date, templateId, dirty',
      sets: 'id, sessionId, exerciseId, [sessionId+exerciseId], dirty',
      remarks: 'id, sessionId, dirty',
      settings: 'id, dirty',
      meta: 'key',
    })
    // v2: personal records
    this.version(2).stores({
      prs: 'id, lift, date, dirty',
    })
    // v3: custom PR types
    this.version(3).stores({
      prTypes: 'id, order, dirty',
    })
  }
}

export const db = new WorkoutDB()

export const uid = () => crypto.randomUUID()

/** Write a record, marking it changed so sync pushes it. */
export async function save<T extends Base>(table: Table<T, string>, rec: Omit<T, 'updatedAt' | 'dirty'> & Partial<Base>) {
  const full = { ...rec, updatedAt: Date.now(), dirty: 1 } as T
  await table.put(full)
  notifyChange()
  return full
}

/** Soft delete (so the deletion reaches other devices). */
export async function remove<T extends Base>(table: Table<T, string>, id: string) {
  const existing = await table.get(id)
  if (!existing) return
  await table.put({ ...existing, deleted: 1, updatedAt: Date.now(), dirty: 1 })
  notifyChange()
}

export const alive = <T extends Base>(r: T | undefined): r is T => !!r && r.deleted !== 1

export async function getMeta<T>(key: string, fallback: T): Promise<T> {
  const m = await db.meta.get(key)
  return (m?.value as T) ?? fallback
}
export async function setMeta(key: string, value: unknown) {
  await db.meta.put({ key, value })
}

// Sync module subscribes to this to push changes shortly after they happen.
type Listener = () => void
const listeners = new Set<Listener>()
export const onLocalChange = (l: Listener) => {
  listeners.add(l)
  return () => listeners.delete(l)
}
function notifyChange() {
  listeners.forEach((l) => l())
}
