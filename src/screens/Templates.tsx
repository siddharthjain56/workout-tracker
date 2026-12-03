import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../lib/db'
import { ROTATION } from '../lib/seed'
import { setTemplateExercises } from '../lib/actions'
import { Button, Card, Header, TypeBadge } from '../components/ui'
import { AddExerciseSheet } from './SessionLogger'

export default function Templates() {
  const templates = useLiveQuery(() => db.templates.toArray(), []) ?? []
  const exercises = useLiveQuery(() => db.exercises.toArray(), []) ?? []
  const [active, setActive] = useState('PushA')
  const [adding, setAdding] = useState(false)
  const t = templates.find((x) => x.id === active)
  const name = (id: string) => exercises.find((e) => e.id === id)?.name ?? id

  const move = (i: number, dir: -1 | 1) => {
    if (!t) return
    const ids = [...t.exerciseIds]
    const j = i + dir
    if (j < 0 || j >= ids.length) return
    ;[ids[i], ids[j]] = [ids[j], ids[i]]
    setTemplateExercises(t.id, ids)
  }

  return (
    <>
      <Header title="Templates" />
      <div className="mb-4 grid grid-cols-3 gap-2">
        {ROTATION.map((id) => {
          const tt = templates.find((x) => x.id === id)
          return (
            <button
              key={id}
              onClick={() => setActive(id)}
              className={`rounded-xl border py-2 ${active === id ? 'border-orange-500 bg-neutral-900' : 'border-neutral-800'}`}
            >
              {tt && <TypeBadge type={tt.type} label={tt.name} />}
            </button>
          )
        })}
      </div>

      {t && (
        <Card className="p-2">
          {t.exerciseIds.map((id, i) => (
            <div key={id} className="flex items-center gap-1 border-b border-neutral-800 px-2 py-2 last:border-0">
              <span className="w-6 text-sm text-neutral-600">{i + 1}.</span>
              <span className="flex-1 text-sm">{name(id)}</span>
              <button className="px-2 text-neutral-400 disabled:opacity-20" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Move up">↑</button>
              <button className="px-2 text-neutral-400 disabled:opacity-20" disabled={i === t.exerciseIds.length - 1} onClick={() => move(i, 1)} aria-label="Move down">↓</button>
              <button
                className="px-2 text-neutral-500 hover:text-red-400"
                onClick={() => setTemplateExercises(t.id, t.exerciseIds.filter((x) => x !== id))}
                aria-label="Remove"
              >
                ×
              </button>
            </div>
          ))}
          <Button variant="outline" className="mt-2 w-full" onClick={() => setAdding(true)}>
            + Add exercise
          </Button>
        </Card>
      )}
      <p className="mt-3 text-xs text-neutral-500">Changes apply to new sessions. Past sessions keep the exercises they had.</p>

      {t && <AddExerciseSheet open={adding} onClose={() => setAdding(false)} exclude={t.exerciseIds} onPick={(id) => setTemplateExercises(t.id, [...t.exerciseIds, id])} />}
    </>
  )
}
