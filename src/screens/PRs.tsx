import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { format, parseISO } from 'date-fns'
import { db, remove, save, uid, type Lift, type PR } from '../lib/db'
import { today } from '../lib/schedule'
import { Button, Card, Header, NumField, Sheet } from '../components/ui'

const LIFTS: { id: Lift; name: string; exerciseId: string; color: string }[] = [
  { id: 'bench', name: 'Bench press', exerciseId: 'flat-bench-press', color: '#f97316' },
  { id: 'deadlift', name: 'Deadlift', exerciseId: 'deadlift', color: '#3b82f6' },
  { id: 'squat', name: 'Squat', exerciseId: 'barbell-squat', color: '#22c55e' },
]

/** Estimated one-rep max (Epley). */
const e1rm = (kg: number, reps: number) => (reps <= 1 ? kg : Math.round(kg * (1 + reps / 30) * 10) / 10)

/** Heavier weight wins; at the same weight, more reps wins. */
const better = (a: { weightKg: number; reps: number }, b?: { weightKg: number; reps: number }) =>
  !b || a.weightKg > b.weightKg || (a.weightKg === b.weightKg && a.reps > b.reps)

export default function PRs() {
  const prs = useLiveQuery(async () => (await db.prs.toArray()).filter((p) => !p.deleted), []) ?? []
  const [adding, setAdding] = useState<{ lift: Lift; weightKg?: number; reps?: number; date?: string } | null>(null)
  const [confirmDel, setConfirmDel] = useState<PR | null>(null)

  // Heaviest logged set for each lift's exercise, from workout sessions.
  const fromWorkouts = useLiveQuery(async () => {
    const out: Partial<Record<Lift, { weightKg: number; reps: number; date: string }>> = {}
    for (const l of LIFTS) {
      const sets = (await db.sets.where('exerciseId').equals(l.exerciseId).toArray()).filter(
        (s) => !s.deleted && s.weightKg != null && s.weightKg > 0 && (s.reps ?? 0) >= 1,
      )
      let best: { weightKg: number; reps: number; date: string } | undefined
      for (const s of sets) {
        const session = await db.sessions.get(s.sessionId)
        if (!session || session.deleted) continue
        const cand = { weightKg: s.weightKg!, reps: s.reps!, date: session.date }
        if (better(cand, best)) best = cand
      }
      if (best) out[l.id] = best
    }
    return out
  }, [])

  return (
    <>
      <Header title="Personal records" right={<Button onClick={() => setAdding({ lift: 'bench' })}>+ Record PR</Button>} />

      <div className="space-y-4">
        {LIFTS.map((l) => {
          const list = prs.filter((p) => p.lift === l.id).sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt - a.updatedAt)
          const best = list.reduce<PR | undefined>((b, p) => (better(p, b) ? p : b), undefined)
          const w = fromWorkouts?.[l.id]
          const workoutBeats = w && better(w, best)
          return (
            <Card key={l.id}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="flex items-center gap-2 font-semibold">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ background: l.color }} />
                    {l.name}
                  </h2>
                  {best ? (
                    <>
                      <p className="mt-2 text-3xl font-bold tabular-nums">
                        {best.weightKg}
                        <span className="ml-1 text-base font-normal text-neutral-400">kg</span>
                        {best.reps > 1 && <span className="ml-2 text-base font-normal text-neutral-400">× {best.reps}</span>}
                      </p>
                      <p className="mt-0.5 text-xs text-neutral-500">
                        {format(parseISO(best.date), 'd MMM yyyy')}
                        {best.reps > 1 && ` · est. 1RM ${e1rm(best.weightKg, best.reps)} kg`}
                      </p>
                    </>
                  ) : (
                    <p className="mt-2 text-sm text-neutral-500">No PR recorded yet</p>
                  )}
                </div>
                <Button variant="outline" className="shrink-0" onClick={() => setAdding({ lift: l.id })}>
                  + Add
                </Button>
              </div>

              {workoutBeats && (
                <div className="mt-3 flex items-center justify-between gap-2 rounded-xl bg-neutral-950 px-3 py-2 text-sm">
                  <span className="text-neutral-300">
                    🏆 Logged {w.reps}×{w.weightKg} kg on {format(parseISO(w.date), 'd MMM')}
                  </span>
                  <button className="shrink-0 font-semibold text-orange-400" onClick={() => setAdding({ lift: l.id, ...w })}>
                    Save as PR
                  </button>
                </div>
              )}

              {list.length > 0 && (
                <details className="mt-3">
                  <summary className="cursor-pointer text-xs text-neutral-400">History ({list.length})</summary>
                  <div className="mt-2 divide-y divide-neutral-800">
                    {list.map((p) => (
                      <div key={p.id} className="flex items-center gap-2 py-2 text-sm">
                        <span className="w-20 shrink-0 text-neutral-500">{format(parseISO(p.date), 'd MMM yy')}</span>
                        <span className="flex-1 tabular-nums">
                          {p.reps}×{p.weightKg} kg
                          {p.note && <span className="block truncate text-xs text-neutral-500">{p.note}</span>}
                        </span>
                        <button className="px-2 text-neutral-600 hover:text-red-400" onClick={() => setConfirmDel(p)} aria-label="Delete PR">
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                </details>
              )}
            </Card>
          )
        })}
      </div>

      {adding && <AddPRSheet initial={adding} onClose={() => setAdding(null)} />}

      <Sheet open={!!confirmDel} onClose={() => setConfirmDel(null)} title="Delete this PR?">
        {confirmDel && (
          <p className="mb-4 text-sm text-neutral-400">
            {confirmDel.reps}×{confirmDel.weightKg} kg on {format(parseISO(confirmDel.date), 'd MMM yyyy')}
          </p>
        )}
        <Button
          variant="danger"
          className="w-full"
          onClick={async () => {
            if (confirmDel) await remove(db.prs, confirmDel.id)
            setConfirmDel(null)
          }}
        >
          Delete
        </Button>
      </Sheet>
    </>
  )
}

function AddPRSheet({ initial, onClose }: { initial: { lift: Lift; weightKg?: number; reps?: number; date?: string }; onClose: () => void }) {
  const [lift, setLift] = useState<Lift>(initial.lift)
  const [weight, setWeight] = useState<number | null>(initial.weightKg ?? null)
  const [reps, setReps] = useState<number | null>(initial.reps ?? 1)
  const [date, setDate] = useState(initial.date ?? today())
  const [note, setNote] = useState('')
  const valid = weight != null && weight > 0 && reps != null && reps >= 1

  return (
    <Sheet open onClose={onClose} title="Record a PR">
      <div className="mb-4 grid grid-cols-3 gap-2">
        {LIFTS.map((l) => (
          <button
            key={l.id}
            onClick={() => setLift(l.id)}
            className={`rounded-xl border py-2.5 text-sm ${lift === l.id ? 'border-orange-500 bg-neutral-800 font-semibold' : 'border-neutral-800'}`}
          >
            {l.name.replace(' press', '')}
          </button>
        ))}
      </div>
      <div className="mb-3 grid grid-cols-2 gap-3">
        <label className="text-xs text-neutral-400">
          Weight (kg)
          <div className="mt-1"><NumField value={weight} onChange={setWeight} placeholder="kg" /></div>
        </label>
        <label className="text-xs text-neutral-400">
          Reps
          <div className="mt-1"><NumField value={reps} onChange={(n) => setReps(n == null ? null : Math.round(n))} placeholder="1" /></div>
        </label>
      </div>
      <label className="mb-3 block text-xs text-neutral-400">
        Date
        <input
          type="date"
          value={date}
          max={today()}
          onChange={(e) => e.target.value && setDate(e.target.value)}
          className="mt-1 w-full rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-2 text-base text-neutral-100"
        />
      </label>
      <label className="mb-4 block text-xs text-neutral-400">
        Note (optional)
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="e.g. belt, paused, competition"
          className="mt-1 w-full rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-2 text-base text-neutral-100 placeholder:text-neutral-600 focus:border-orange-500 focus:outline-none"
        />
      </label>
      <Button
        className="w-full py-3"
        disabled={!valid}
        onClick={async () => {
          await save(db.prs, { id: uid(), lift, weightKg: weight!, reps: reps!, date, note: note.trim() || undefined })
          onClose()
        }}
      >
        Save PR
      </Button>
    </Sheet>
  )
}
