import { db, remove, save, uid, SYNCED_TABLES, type DayType, type Drop, type Session, type SetEntry, type Base } from './db'
import { roundPlate } from './format'
import { seed } from './seed'
import { resetCursor, syncNow } from './sync'

/* ---------- sessions ---------- */

export async function startSession(date: string, templateId: string): Promise<string> {
  const t = await db.templates.get(templateId)
  const s = await save(db.sessions, {
    id: uid(),
    date,
    templateId,
    exerciseIds: t?.exerciseIds ?? [],
    startedAt: Date.now(),
  } as Session)
  return s.id
}

export async function finishSession(id: string, remark: string) {
  const s = await db.sessions.get(id)
  if (s) await save(db.sessions, { ...s, remark, endedAt: Date.now() })
}

export async function deleteSession(id: string) {
  const sets = await db.sets.where('sessionId').equals(id).toArray()
  for (const x of sets) await remove(db.sets, x.id)
  const remarks = await db.remarks.where('sessionId').equals(id).toArray()
  for (const r of remarks) await remove(db.remarks, r.id)
  await remove(db.sessions, id)
}

export async function addExerciseToSession(sessionId: string, exerciseId: string) {
  const s = await db.sessions.get(sessionId)
  if (s && !s.exerciseIds.includes(exerciseId)) await save(db.sessions, { ...s, exerciseIds: [...s.exerciseIds, exerciseId] })
}

/* ---------- sets ---------- */

export async function addSet(sessionId: string, exerciseId: string, prev?: SetEntry) {
  const existing = (await db.sets.where('[sessionId+exerciseId]').equals([sessionId, exerciseId]).toArray()).filter((s) => !s.deleted)
  const last = existing.sort((a, b) => a.setNumber - b.setNumber).at(-1) ?? prev
  await save(db.sets, {
    id: uid(),
    sessionId,
    exerciseId,
    setNumber: existing.length + 1,
    reps: last?.reps ?? null,
    weightKg: last?.weightKg ?? null,
  } as SetEntry)
}

export async function updateSet(id: string, patch: Partial<Pick<SetEntry, 'reps' | 'weightKg'>>) {
  const s = await db.sets.get(id)
  if (s) await save(db.sets, { ...s, ...patch })
}

/**
 * Add a drop to the last set of this exercise (adds a set first if there is none).
 * Pre-fills from last session's matching drop, otherwise ~80% of the previous weight.
 */
export async function addDrop(sessionId: string, exerciseId: string, prevSets?: SetEntry[]) {
  const sets = (await db.sets.where('[sessionId+exerciseId]').equals([sessionId, exerciseId]).toArray())
    .filter((s) => !s.deleted)
    .sort((a, b) => a.setNumber - b.setNumber)
  let last = sets.at(-1)
  if (!last) {
    await addSet(sessionId, exerciseId, prevSets?.[0])
    return
  }
  const drops = last.drops ?? []
  const prevDrop = prevSets?.find((p) => p.setNumber === last!.setNumber)?.drops?.[drops.length]
  const fromKg = drops.at(-1)?.weightKg ?? last.weightKg
  const drop: Drop = {
    id: uid(),
    reps: prevDrop?.reps ?? null,
    weightKg: prevDrop?.weightKg ?? (fromKg != null ? roundPlate(fromKg * 0.8) : null),
  }
  last = (await db.sets.get(last.id))!
  await save(db.sets, { ...last, drops: [...(last.drops ?? []), drop] })
}

export async function updateDrop(setId: string, dropId: string, patch: Partial<Pick<Drop, 'reps' | 'weightKg'>>) {
  const s = await db.sets.get(setId)
  if (s) await save(db.sets, { ...s, drops: (s.drops ?? []).map((d) => (d.id === dropId ? { ...d, ...patch } : d)) })
}

export async function deleteDrop(setId: string, dropId: string) {
  const s = await db.sets.get(setId)
  if (s) await save(db.sets, { ...s, drops: (s.drops ?? []).filter((d) => d.id !== dropId) })
}

export async function deleteSet(id: string) {
  const s = await db.sets.get(id)
  if (!s) return
  await remove(db.sets, id)
  // renumber the remaining sets
  const rest = (await db.sets.where('[sessionId+exerciseId]').equals([s.sessionId, s.exerciseId]).toArray())
    .filter((x) => !x.deleted)
    .sort((a, b) => a.setNumber - b.setNumber)
  for (let i = 0; i < rest.length; i++) if (rest[i].setNumber !== i + 1) await save(db.sets, { ...rest[i], setNumber: i + 1 })
}

/** Sets from the most recent other session that included this exercise. */
export async function previousSets(exerciseId: string, currentSessionId?: string): Promise<{ session: Session; sets: SetEntry[] } | null> {
  const all = (await db.sets.where('exerciseId').equals(exerciseId).toArray()).filter(
    (s) => !s.deleted && s.sessionId !== currentSessionId && (s.reps != null || s.weightKg != null),
  )
  if (!all.length) return null
  const sessionIds = [...new Set(all.map((s) => s.sessionId))]
  const sessions = (await db.sessions.bulkGet(sessionIds)).filter((s): s is Session => !!s && !s.deleted)
  const current = currentSessionId ? await db.sessions.get(currentSessionId) : undefined
  const candidates = sessions
    .filter((s) => !current || s.date < current.date || (s.date === current.date && s.startedAt < current.startedAt))
    .sort((a, b) => (a.date === b.date ? b.startedAt - a.startedAt : b.date.localeCompare(a.date)))
  const best = candidates[0]
  if (!best) return null
  return { session: best, sets: all.filter((s) => s.sessionId === best.id).sort((a, b) => a.setNumber - b.setNumber) }
}

/* ---------- remarks ---------- */

export async function saveRemark(sessionId: string, exerciseId: string, text: string) {
  await save(db.remarks, { id: `${sessionId}:${exerciseId}`, sessionId, exerciseId, text, deleted: 0 })
}

/* ---------- calendar ---------- */

export async function setDay(date: string, type: DayType, templateId?: string) {
  await save(db.dayPlans, { id: date, type, templateId, deleted: 0 })
}
export async function clearDay(date: string) {
  await remove(db.dayPlans, date)
}

/* ---------- templates / exercises ---------- */

export async function setTemplateExercises(templateId: string, exerciseIds: string[]) {
  const t = await db.templates.get(templateId)
  if (t) await save(db.templates, { ...t, exerciseIds })
}

export async function createExercise(name: string): Promise<string> {
  const e = await save(db.exercises, { id: uid(), name: name.trim() })
  return e.id
}

/* ---------- backup ---------- */

export async function exportJSON(): Promise<string> {
  const out: Record<string, unknown> = { app: 'workout-tracker', version: 1, exportedAt: new Date().toISOString() }
  for (const name of SYNCED_TABLES) out[name] = (await db[name].toArray()).map(({ dirty: _d, ...r }) => r)
  return JSON.stringify(out, null, 2)
}

export async function importJSON(text: string) {
  const data = JSON.parse(text)
  if (data?.app !== 'workout-tracker') throw new Error('This file is not a Workout Tracker backup.')
  const now = Date.now()
  await db.transaction('rw', SYNCED_TABLES.map((n) => db[n]), async () => {
    for (const name of SYNCED_TABLES) {
      const rows = (data[name] ?? []) as Base[]
      // Restored records count as fresh edits so they win and sync to the cloud.
      await (db[name] as unknown as import('dexie').Table<Base, string>).bulkPut(rows.map((r) => ({ ...r, updatedAt: now, dirty: 1 })))
    }
  })
  syncNow()
}

/** Clears this device. If signed in, the cloud copy downloads again. */
export async function resetDevice() {
  await db.transaction('rw', [...SYNCED_TABLES.map((n) => db[n]), db.meta], async () => {
    for (const name of SYNCED_TABLES) await db[name].clear()
    await db.meta.clear()
  })
  await resetCursor()
  await seed()
  syncNow()
}
