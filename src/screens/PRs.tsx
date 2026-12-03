import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { format, parseISO } from 'date-fns'
import { db, remove, save, uid, type PR, type PRKind, type PRType } from '../lib/db'
import { today } from '../lib/schedule'
import { Button, Card, Header, NumField, Sheet } from '../components/ui'

const COLORS = ['#f97316', '#3b82f6', '#22c55e', '#a855f7', '#eab308', '#ec4899', '#14b8a6', '#ef4444']

const KINDS: { id: PRKind; label: string; hint: string }[] = [
  { id: 'weight', label: 'Weight', hint: 'kg × reps, e.g. bench, OHP' },
  { id: 'reps', label: 'Reps', hint: 'max reps, e.g. pull-ups, push-ups' },
  { id: 'time', label: 'Time', hint: 'm:ss, e.g. plank, 5k run' },
  { id: 'distance', label: 'Distance', hint: 'km, e.g. longest run' },
  { id: 'number', label: 'Other', hint: 'any number with your own unit' },
]

/** Estimated one-rep max (Epley). */
const e1rm = (kg: number, reps: number) => (reps <= 1 ? kg : Math.round(kg * (1 + reps / 30) * 10) / 10)

export const fmtTime = (sec: number) => {
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = Math.round(sec % 60)
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`
}
/** "1:30" → 90, "1:02:03" → 3723, "45" → 45 */
export const parseTime = (t: string): number | null => {
  if (!/^\d+(:\d{1,2}){0,2}$/.test(t.trim())) return null
  return t.trim().split(':').map(Number).reduce((acc, n) => acc * 60 + n, 0)
}

/** Big number + small unit for a PR. */
function display(t: PRType, p: PR): { main: string; unit: string; extra?: string } {
  switch (t.kind) {
    case 'weight':
      return { main: String(p.weightKg ?? 0), unit: (p.reps ?? 1) > 1 ? `kg × ${p.reps}` : 'kg', extra: (p.reps ?? 1) > 1 ? `est. 1RM ${e1rm(p.weightKg ?? 0, p.reps ?? 1)} kg` : undefined }
    case 'reps':
      return { main: String(p.value ?? 0), unit: 'reps' }
    case 'time':
      return { main: fmtTime(p.value ?? 0), unit: '' }
    case 'distance':
      return { main: String(p.value ?? 0), unit: 'km' }
    default:
      return { main: String(p.value ?? 0), unit: t.unit ?? '' }
  }
}
const short = (t: PRType, p: PR) => {
  const d = display(t, p)
  return t.kind === 'weight' ? `${p.reps ?? 1}×${p.weightKg} kg` : `${d.main} ${d.unit}`.trim()
}

/** Is a better than b for this PR type? */
function better(t: PRType, a: { weightKg?: number; reps?: number; value?: number }, b?: { weightKg?: number; reps?: number; value?: number }) {
  if (!b) return true
  if (t.kind === 'weight') {
    const aw = a.weightKg ?? 0, bw = b.weightKg ?? 0
    return aw > bw || (aw === bw && (a.reps ?? 1) > (b.reps ?? 1))
  }
  const av = a.value ?? 0, bv = b.value ?? 0
  return t.lowerIsBetter ? av < bv : av > bv
}

type Draft = { lift?: string; weightKg?: number; reps?: number; date?: string }

export default function PRs() {
  const types = useLiveQuery(async () => (await db.prTypes.toArray()).filter((t) => !t.deleted).sort((a, b) => a.order - b.order), []) ?? []
  const prs = useLiveQuery(async () => (await db.prs.toArray()).filter((p) => !p.deleted), []) ?? []
  const [adding, setAdding] = useState<Draft | null>(null)
  const [newType, setNewType] = useState(false)
  const [confirmDel, setConfirmDel] = useState<{ pr?: PR; type?: PRType } | null>(null)

  // Heaviest logged set for each weight PR that is linked to an exercise.
  const fromWorkouts = useLiveQuery(async () => {
    const out: Record<string, { weightKg: number; reps: number; date: string }> = {}
    const all = (await db.prTypes.toArray()).filter((t) => !t.deleted && t.kind === 'weight' && t.exerciseId)
    for (const t of all) {
      const sets = (await db.sets.where('exerciseId').equals(t.exerciseId!).toArray()).filter(
        (s) => !s.deleted && s.weightKg != null && s.weightKg > 0 && (s.reps ?? 0) >= 1,
      )
      let best: { weightKg: number; reps: number; date: string } | undefined
      for (const s of sets) {
        const session = await db.sessions.get(s.sessionId)
        if (!session || session.deleted) continue
        const cand = { weightKg: s.weightKg!, reps: s.reps!, date: session.date }
        if (better(t, cand, best)) best = cand
      }
      if (best) out[t.id] = best
    }
    return out
  }, [])

  return (
    <>
      <Header title="Personal records" right={<Button onClick={() => setAdding({})}>+ Record PR</Button>} />

      <div className="space-y-4">
        {types.map((t, ti) => {
          const color = COLORS[ti % COLORS.length]
          const list = prs.filter((p) => p.lift === t.id).sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt - a.updatedAt)
          const best = list.reduce<PR | undefined>((b, p) => (better(t, p, b) ? p : b), undefined)
          const d = best && display(t, best)
          const w = fromWorkouts?.[t.id]
          const workoutBeats = w && better(t, w, best)
          return (
            <Card key={t.id}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="flex items-center gap-2 font-semibold">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: color }} />
                    <span className="truncate">{t.name}</span>
                  </h2>
                  {best && d ? (
                    <>
                      <p className="mt-2 text-3xl font-bold tabular-nums">
                        {d.main}
                        {d.unit && <span className="ml-1.5 text-base font-normal text-neutral-400">{d.unit}</span>}
                      </p>
                      <p className="mt-0.5 text-xs text-neutral-500">
                        {format(parseISO(best.date), 'd MMM yyyy')}
                        {d.extra && ` · ${d.extra}`}
                      </p>
                    </>
                  ) : (
                    <p className="mt-2 text-sm text-neutral-500">No PR recorded yet</p>
                  )}
                </div>
                <Button variant="outline" className="shrink-0" onClick={() => setAdding({ lift: t.id })}>
                  + Add
                </Button>
              </div>

              {workoutBeats && (
                <div className="mt-3 flex items-center justify-between gap-2 rounded-xl bg-neutral-950 px-3 py-2 text-sm">
                  <span className="text-neutral-300">
                    🏆 Logged {w.reps}×{w.weightKg} kg on {format(parseISO(w.date), 'd MMM')}
                  </span>
                  <button className="shrink-0 font-semibold text-orange-400" onClick={() => setAdding({ lift: t.id, ...w })}>
                    Save as PR
                  </button>
                </div>
              )}

              <details className="mt-3">
                <summary className="cursor-pointer text-xs text-neutral-400">History ({list.length})</summary>
                <div className="mt-2 divide-y divide-neutral-800">
                  {list.map((p) => (
                    <div key={p.id} className="flex items-center gap-2 py-2 text-sm">
                      <span className="w-20 shrink-0 text-neutral-500">{format(parseISO(p.date), 'd MMM yy')}</span>
                      <span className="min-w-0 flex-1 tabular-nums">
                        {short(t, p)}
                        {p.note && <span className="block truncate text-xs text-neutral-500">{p.note}</span>}
                      </span>
                      <button className="px-2 text-neutral-600 hover:text-red-400" onClick={() => setConfirmDel({ pr: p })} aria-label="Delete PR">
                        ×
                      </button>
                    </div>
                  ))}
                </div>
                <button className="mt-2 text-xs text-red-400/80 hover:text-red-400" onClick={() => setConfirmDel({ type: t })}>
                  Remove “{t.name}” from PRs
                </button>
              </details>
            </Card>
          )
        })}

        <button
          onClick={() => setNewType(true)}
          className="w-full rounded-2xl border border-dashed border-neutral-700 py-4 text-sm text-neutral-300 hover:border-orange-500 hover:text-orange-400"
        >
          + New PR type (pull-ups, plank, 5k run, anything…)
        </button>
      </div>

      {adding && (
        <RecordPRSheet
          types={types}
          initial={adding}
          onClose={() => setAdding(null)}
          onNewType={() => {
            setAdding(null)
            setNewType(true)
          }}
        />
      )}
      {newType && (
        <NewTypeSheet
          nextOrder={types.length ? Math.max(...types.map((t) => t.order)) + 1 : 0}
          onClose={() => setNewType(false)}
          onCreated={(id) => {
            setNewType(false)
            setAdding({ lift: id })
          }}
        />
      )}

      <Sheet open={!!confirmDel} onClose={() => setConfirmDel(null)} title={confirmDel?.type ? `Remove “${confirmDel.type.name}”?` : 'Delete this PR?'}>
        <p className="mb-4 text-sm text-neutral-400">
          {confirmDel?.type
            ? 'This PR type and all PRs recorded under it will be removed.'
            : confirmDel?.pr && `${format(parseISO(confirmDel.pr.date), 'd MMM yyyy')}`}
        </p>
        <Button
          variant="danger"
          className="w-full"
          onClick={async () => {
            if (confirmDel?.pr) await remove(db.prs, confirmDel.pr.id)
            if (confirmDel?.type) {
              for (const p of prs.filter((x) => x.lift === confirmDel.type!.id)) await remove(db.prs, p.id)
              await remove(db.prTypes, confirmDel.type.id)
            }
            setConfirmDel(null)
          }}
        >
          {confirmDel?.type ? 'Remove' : 'Delete'}
        </Button>
      </Sheet>
    </>
  )
}

function RecordPRSheet({ types, initial, onClose, onNewType }: { types: PRType[]; initial: Draft; onClose: () => void; onNewType: () => void }) {
  const [lift, setLift] = useState(initial.lift ?? types[0]?.id)
  const t = types.find((x) => x.id === lift)
  const [weight, setWeight] = useState<number | null>(initial.weightKg ?? null)
  const [reps, setReps] = useState<number | null>(initial.reps ?? 1)
  const [value, setValue] = useState<number | null>(null)
  const [timeText, setTimeText] = useState('')
  const [date, setDate] = useState(initial.date ?? today())
  const [note, setNote] = useState('')

  const time = parseTime(timeText)
  const valid =
    !!t &&
    (t.kind === 'weight' ? weight != null && weight > 0 && reps != null && reps >= 1 : t.kind === 'time' ? time != null && time > 0 : value != null && value > 0)

  const input = 'mt-1 w-full rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-2 text-base text-neutral-100 placeholder:text-neutral-600 focus:border-orange-500 focus:outline-none'

  return (
    <Sheet open onClose={onClose} title="Record a PR">
      <div className="mb-4 flex flex-wrap gap-2">
        {types.map((x) => (
          <button
            key={x.id}
            onClick={() => setLift(x.id)}
            className={`rounded-full border px-3 py-1.5 text-sm ${lift === x.id ? 'border-orange-500 bg-neutral-800 font-semibold' : 'border-neutral-800'}`}
          >
            {x.name}
          </button>
        ))}
        <button onClick={onNewType} className="rounded-full border border-dashed border-neutral-700 px-3 py-1.5 text-sm text-neutral-400">
          + New
        </button>
      </div>

      {t && (
        <>
          {t.kind === 'weight' ? (
            <div className="mb-3 grid grid-cols-2 gap-3">
              <label className="text-xs text-neutral-400">
                Weight (kg)
                <div className="mt-1"><NumField key={`w${lift}`} value={weight} onChange={setWeight} placeholder="kg" /></div>
              </label>
              <label className="text-xs text-neutral-400">
                Reps
                <div className="mt-1"><NumField key={`r${lift}`} value={reps} onChange={(n) => setReps(n == null ? null : Math.round(n))} placeholder="1" /></div>
              </label>
            </div>
          ) : t.kind === 'time' ? (
            <label className="mb-3 block text-xs text-neutral-400">
              Time (m:ss or h:mm:ss){t.lowerIsBetter ? ' · lower is better' : ''}
              <input inputMode="numeric" value={timeText} onChange={(e) => setTimeText(e.target.value)} placeholder="e.g. 2:30" className={input} />
            </label>
          ) : (
            <label className="mb-3 block text-xs text-neutral-400">
              {t.kind === 'reps' ? 'Reps' : t.kind === 'distance' ? 'Distance (km)' : `Value${t.unit ? ` (${t.unit})` : ''}`}
              {t.lowerIsBetter ? ' · lower is better' : ''}
              <div className="mt-1"><NumField key={`v${lift}`} value={value} onChange={setValue} placeholder="0" /></div>
            </label>
          )}

          <label className="mb-3 block text-xs text-neutral-400">
            Date
            <input type="date" value={date} max={today()} onChange={(e) => e.target.value && setDate(e.target.value)} className={input} />
          </label>
          <label className="mb-4 block text-xs text-neutral-400">
            Note (optional)
            <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. belt, paused, competition" className={input} />
          </label>
        </>
      )}

      <Button
        className="w-full py-3"
        disabled={!valid}
        onClick={async () => {
          if (!t) return
          const base = { id: uid(), lift: t.id, date, note: note.trim() || undefined }
          const rec: Omit<PR, 'updatedAt' | 'dirty'> =
            t.kind === 'weight' ? { ...base, weightKg: weight!, reps: reps! } : { ...base, value: t.kind === 'time' ? time! : value! }
          await save(db.prs, rec)
          onClose()
        }}
      >
        Save PR
      </Button>
    </Sheet>
  )
}

function NewTypeSheet({ nextOrder, onClose, onCreated }: { nextOrder: number; onClose: () => void; onCreated: (id: string) => void }) {
  const exercises = useLiveQuery(async () => (await db.exercises.toArray()).filter((e) => !e.deleted).sort((a, b) => a.name.localeCompare(b.name)), []) ?? []
  const [name, setName] = useState('')
  const [kind, setKind] = useState<PRKind>('weight')
  const [unit, setUnit] = useState('')
  const [lower, setLower] = useState(false)
  const [exerciseId, setExerciseId] = useState('')

  const input = 'mt-1 w-full rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-2 text-base text-neutral-100 placeholder:text-neutral-600 focus:border-orange-500 focus:outline-none'

  return (
    <Sheet open onClose={onClose} title="New PR type">
      <label className="mb-3 block text-xs text-neutral-400">
        Name
        <input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Pull-ups, Plank, 5k run, OHP" className={input} />
      </label>

      <p className="mb-1 text-xs text-neutral-400">Measured as</p>
      <div className="mb-1 grid grid-cols-5 gap-1.5">
        {KINDS.map((k) => (
          <button
            key={k.id}
            onClick={() => {
              setKind(k.id)
              setLower(false)
            }}
            className={`rounded-lg border py-2 text-xs ${kind === k.id ? 'border-orange-500 bg-neutral-800 font-semibold' : 'border-neutral-800'}`}
          >
            {k.label}
          </button>
        ))}
      </div>
      <p className="mb-3 text-xs text-neutral-500">{KINDS.find((k) => k.id === kind)?.hint}</p>

      {kind === 'number' && (
        <label className="mb-3 block text-xs text-neutral-400">
          Unit
          <input value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="e.g. cal, m, laps" className={input} />
        </label>
      )}

      {kind === 'weight' && (
        <label className="mb-3 block text-xs text-neutral-400">
          Suggest PRs from this workout exercise (optional)
          <select value={exerciseId} onChange={(e) => setExerciseId(e.target.value)} className={input}>
            <option value="">None</option>
            {exercises.map((e) => (
              <option key={e.id} value={e.id}>{e.name}</option>
            ))}
          </select>
        </label>
      )}

      {kind !== 'weight' && (
        <label className="mb-4 flex items-center justify-between text-sm">
          <span>
            Lower is better
            <span className="block text-xs text-neutral-500">e.g. a run time. Leave off for plank holds, reps…</span>
          </span>
          <input type="checkbox" checked={lower} onChange={(e) => setLower(e.target.checked)} className="h-5 w-5 accent-orange-500" />
        </label>
      )}

      <Button
        className="w-full py-3"
        disabled={!name.trim()}
        onClick={async () => {
          const t = await save(db.prTypes, {
            id: uid(),
            name: name.trim(),
            kind,
            unit: kind === 'number' ? unit.trim() || undefined : undefined,
            lowerIsBetter: kind !== 'weight' ? lower : undefined,
            exerciseId: kind === 'weight' ? exerciseId || undefined : undefined,
            order: nextOrder,
          })
          onCreated(t.id)
        }}
      >
        Create
      </Button>
    </Sheet>
  )
}
