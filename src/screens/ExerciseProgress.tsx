import { useLiveQuery } from 'dexie-react-hooks'
import { format, parseISO } from 'date-fns'
import { db, type Session } from '../lib/db'
import { go } from '../lib/hooks'
import { Card, Header, LineChart } from '../components/ui'

export default function ExerciseProgress({ exerciseId }: { exerciseId: string }) {
  const ex = useLiveQuery(() => db.exercises.get(exerciseId), [exerciseId])
  const rows = useLiveQuery(async () => {
    const sets = (await db.sets.where('exerciseId').equals(exerciseId).toArray()).filter((s) => !s.deleted)
    const sessions = (await db.sessions.bulkGet([...new Set(sets.map((s) => s.sessionId))])).filter((s): s is Session => !!s && !s.deleted)
    return sessions
      .sort((a, b) => a.date.localeCompare(b.date) || a.startedAt - b.startedAt)
      .map((s) => {
        const ss = sets.filter((x) => x.sessionId === s.id).sort((a, b) => a.setNumber - b.setNumber)
        return {
          session: s,
          sets: ss,
          top: Math.max(0, ...ss.map((x) => x.weightKg ?? 0)),
          volume: ss.reduce((v, x) => v + (x.reps ?? 0) * (x.weightKg ?? 0), 0),
        }
      })
  }, [exerciseId])
  const remarks = useLiveQuery(async () => {
    const all = await db.remarks.toArray()
    return new Map(all.filter((r) => r.exerciseId === exerciseId && !r.deleted && r.text).map((r) => [r.sessionId, r.text]))
  }, [exerciseId])

  const data = rows ?? []
  const label = (s: Session) => format(parseISO(s.date), 'd MMM')

  return (
    <>
      <Header title={ex?.name ?? 'Exercise'} back={() => go('history')} />
      <Card className="mb-4">
        <h3 className="mb-1 text-sm font-semibold">Top weight per session</h3>
        <LineChart unit="kg" points={data.map((r) => ({ label: label(r.session), value: r.top }))} />
      </Card>
      <Card className="mb-4">
        <h3 className="mb-1 text-sm font-semibold">Volume per session (reps × kg)</h3>
        <LineChart unit="kg" color="#3b82f6" points={data.map((r) => ({ label: label(r.session), value: Math.round(r.volume) }))} />
      </Card>

      <div className="space-y-2">
        {[...data].reverse().map((r) => (
          <Card key={r.session.id}>
            <div className="flex justify-between text-sm">
              <span className="font-semibold">{format(parseISO(r.session.date), 'EEE d MMM yyyy')}</span>
              <span className="text-neutral-500">top {r.top} kg</span>
            </div>
            <p className="mt-1 text-sm tabular-nums text-neutral-300">{r.sets.map((s) => `${s.reps ?? '–'}×${s.weightKg ?? '–'}`).join('  ·  ')}</p>
            {remarks?.get(r.session.id) && <p className="mt-1 text-xs text-neutral-500">“{remarks.get(r.session.id)}”</p>}
          </Card>
        ))}
      </div>
    </>
  )
}
