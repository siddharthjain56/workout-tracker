import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { format, parseISO } from 'date-fns'
import { db, save, type SetEntry } from '../lib/db'
import { go } from '../lib/hooks'
import { addDrop, addExerciseToSession, addSet, createExercise, deleteDrop, deleteSession, deleteSet, finishSession, previousSets, saveRemark, updateDrop, updateSet } from '../lib/actions'
import { fmtSet } from '../lib/format'
import { Button, Card, Header, NumField, RemarkBox, Sheet } from '../components/ui'

export default function SessionLogger({ id }: { id?: string }) {
  const session = useLiveQuery(() => (id ? db.sessions.get(id) : undefined), [id])
  const template = useLiveQuery(() => (session ? db.templates.get(session.templateId) : undefined), [session?.templateId])
  const [sessionRemark, setSessionRemark] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  if (session === undefined) return <Header title="Loading…" back={() => go('')} />
  if (!session || session.deleted) return <Header title="Session not found" back={() => go('')} />

  const remark = sessionRemark ?? session.remark ?? ''
  const finished = !!session.endedAt

  return (
    <>
      <Header
        title={template?.name ?? 'Session'}
        back={() => history.length > 1 ? history.back() : go('')}
        right={<span className="text-xs text-neutral-500">{format(parseISO(session.date), 'EEE d MMM')}</span>}
      />

      <div className="space-y-4">
        {session.exerciseIds.map((exId, i) => (
          <ExerciseBlock key={exId} index={i + 1} sessionId={session.id} exerciseId={exId} />
        ))}
      </div>

      <Button variant="outline" className="mt-4 w-full" onClick={() => setAdding(true)}>
        + Add exercise
      </Button>

      <Card className="mt-6">
        <h3 className="mb-2 text-sm font-semibold">Session remark</h3>
        <RemarkBox
          value={remark}
          onSave={async (t) => {
            setSessionRemark(t)
            const s = await db.sessions.get(session.id)
            if (s) await save(db.sessions, { ...s, remark: t })
          }}
          placeholder="How did it feel overall?"
        />
      </Card>

      <Button
        className="mt-6 w-full py-3 text-base"
        onClick={async () => {
          await finishSession(session.id, remark)
          go('')
        }}
      >
        {finished ? 'Save changes' : 'Finish session'}
      </Button>
      <button className="mt-6 w-full text-center text-sm text-red-400" onClick={() => setConfirmDelete(true)}>
        Delete this session
      </button>

      <AddExerciseSheet open={adding} onClose={() => setAdding(false)} onPick={(exId) => addExerciseToSession(session.id, exId)} exclude={session.exerciseIds} />

      <Sheet open={confirmDelete} onClose={() => setConfirmDelete(false)} title="Delete session?">
        <p className="mb-4 text-sm text-neutral-400">All sets and remarks in this session will be removed.</p>
        <Button
          variant="danger"
          className="w-full"
          onClick={async () => {
            await deleteSession(session.id)
            go('')
          }}
        >
          Delete
        </Button>
      </Sheet>
    </>
  )
}

function ExerciseBlock({ index, sessionId, exerciseId }: { index: number; sessionId: string; exerciseId: string }) {
  const ex = useLiveQuery(() => db.exercises.get(exerciseId), [exerciseId])
  const sets =
    useLiveQuery(
      async () =>
        (await db.sets.where('[sessionId+exerciseId]').equals([sessionId, exerciseId]).toArray())
          .filter((s) => !s.deleted)
          .sort((a, b) => a.setNumber - b.setNumber),
      [sessionId, exerciseId],
    ) ?? []
  const prev = useLiveQuery(() => previousSets(exerciseId, sessionId), [exerciseId, sessionId])
  const remark = useLiveQuery(() => db.remarks.get(`${sessionId}:${exerciseId}`), [sessionId, exerciseId])

  return (
    <Card>
      <div className="mb-1 flex items-baseline justify-between gap-2">
        <h3 className="font-semibold">
          <span className="mr-1.5 text-neutral-600">{index}.</span>
          {ex?.name ?? exerciseId}
        </h3>
      </div>
      {prev ? (
        <p className="mb-3 text-xs text-neutral-500">
          Last ({format(parseISO(prev.session.date), 'd MMM')}): {prev.sets.map(fmtSet).join(', ')} kg
        </p>
      ) : (
        <p className="mb-3 text-xs text-neutral-600">No previous data</p>
      )}

      {sets.length > 0 && (
        <div className="mb-2 grid grid-cols-[2rem_1fr_1fr_4.5rem_2rem] items-center gap-2 text-[11px] uppercase tracking-wide text-neutral-500">
          <span>Set</span>
          <span className="text-center">Reps</span>
          <span className="text-center">kg</span>
          <span className="text-center">Last</span>
          <span />
        </div>
      )}
      <div className="space-y-2">
        {sets.map((s) => (
          <SetRow key={s.id} set={s} prev={prev?.sets.find((p) => p.setNumber === s.setNumber)} />
        ))}
      </div>

      <div className="mt-3 grid grid-cols-[1fr_auto] gap-2">
        <Button variant="outline" onClick={() => addSet(sessionId, exerciseId, prev?.sets[sets.length])}>
          + Add set
        </Button>
        <Button
          variant="outline"
          disabled={sets.length === 0}
          title="Add a drop to the last set"
          onClick={() => addDrop(sessionId, exerciseId, prev?.sets)}
        >
          ↘ Drop set
        </Button>
      </div>

      <div className="mt-3">
        <RemarkBox value={remark && !remark.deleted ? remark.text : ''} onSave={(t) => saveRemark(sessionId, exerciseId, t)} placeholder="Remark (form, pain, machine setting…)" />
      </div>
    </Card>
  )
}

function SetRow({ set, prev }: { set: SetEntry; prev?: SetEntry }) {
  return (
    <div className="space-y-1.5">
      <div className="grid grid-cols-[2rem_1fr_1fr_4.5rem_2rem] items-center gap-2">
        <span className="text-center text-sm text-neutral-400">{set.setNumber}</span>
        <NumField value={set.reps} placeholder={prev?.reps?.toString() ?? 'reps'} onChange={(n) => updateSet(set.id, { reps: n == null ? null : Math.round(n) })} />
        <NumField value={set.weightKg} placeholder={prev?.weightKg?.toString() ?? 'kg'} onChange={(n) => updateSet(set.id, { weightKg: n })} />
        <span className="text-center text-xs tabular-nums text-neutral-600">{prev ? `${prev.reps ?? '–'}×${prev.weightKg ?? '–'}` : ''}</span>
        <button onClick={() => deleteSet(set.id)} className="text-lg text-neutral-600 hover:text-red-400" aria-label="Delete set">
          ×
        </button>
      </div>
      {(set.drops ?? []).map((d, i) => {
        const pd = prev?.drops?.[i]
        return (
          <div key={d.id} className="grid grid-cols-[2rem_1fr_1fr_4.5rem_2rem] items-center gap-2">
            <span className="text-center text-xs font-semibold text-orange-400" title="Drop set">↘D{i + 1}</span>
            <NumField value={d.reps} placeholder={pd?.reps?.toString() ?? 'reps'} onChange={(n) => updateDrop(set.id, d.id, { reps: n == null ? null : Math.round(n) })} />
            <NumField value={d.weightKg} placeholder={pd?.weightKg?.toString() ?? 'kg'} onChange={(n) => updateDrop(set.id, d.id, { weightKg: n })} />
            <span className="text-center text-xs tabular-nums text-neutral-600">{pd ? `${pd.reps ?? '–'}×${pd.weightKg ?? '–'}` : ''}</span>
            <button onClick={() => deleteDrop(set.id, d.id)} className="text-lg text-neutral-600 hover:text-red-400" aria-label="Delete drop">
              ×
            </button>
          </div>
        )
      })}
    </div>
  )
}

export function AddExerciseSheet({ open, onClose, onPick, exclude }: { open: boolean; onClose: () => void; onPick: (id: string) => void; exclude: string[] }) {
  const exercises = useLiveQuery(() => db.exercises.toArray(), []) ?? []
  const [q, setQ] = useState('')
  const list = exercises
    .filter((e) => !e.deleted && !exclude.includes(e.id) && e.name.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => a.name.localeCompare(b.name))
  const pick = (id: string) => {
    onPick(id)
    setQ('')
    onClose()
  }
  return (
    <Sheet open={open} onClose={onClose} title="Add exercise">
      <input
        autoFocus
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search or type a new name"
        className="mb-3 w-full rounded-xl border border-neutral-800 bg-neutral-950 px-3 py-2.5 focus:border-orange-500 focus:outline-none"
      />
      {q.trim() && !exercises.some((e) => !e.deleted && e.name.toLowerCase() === q.trim().toLowerCase()) && (
        <Button className="mb-3 w-full" onClick={async () => pick(await createExercise(q))}>
          Create “{q.trim()}”
        </Button>
      )}
      <div className="divide-y divide-neutral-800">
        {list.map((e) => (
          <button key={e.id} onClick={() => pick(e.id)} className="block w-full py-2.5 text-left text-sm hover:text-orange-400">
            {e.name}
          </button>
        ))}
      </div>
    </Sheet>
  )
}
