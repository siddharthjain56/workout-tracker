import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { format, parseISO } from 'date-fns'
import { db } from '../lib/db'
import { go } from '../lib/hooks'
import { typeOfTemplate } from '../lib/schedule'
import { setVolume } from '../lib/format'
import { Card, Header, TypeBadge } from '../components/ui'

export default function History() {
  const [tab, setTab] = useState<'sessions' | 'exercises'>('sessions')
  const sessions = useLiveQuery(async () => (await db.sessions.toArray()).filter((s) => !s.deleted).sort((a, b) => b.date.localeCompare(a.date) || b.startedAt - a.startedAt), []) ?? []
  const templates = useLiveQuery(() => db.templates.toArray(), []) ?? []
  const setCounts = useLiveQuery(async () => {
    const m = new Map<string, { sets: number; volume: number }>()
    for (const s of await db.sets.toArray()) {
      if (s.deleted) continue
      const c = m.get(s.sessionId) ?? { sets: 0, volume: 0 }
      c.sets++
      c.volume += setVolume(s)
      m.set(s.sessionId, c)
    }
    return m
  }, [])
  const exercises = useLiveQuery(async () => {
    const used = new Set((await db.sets.toArray()).filter((s) => !s.deleted).map((s) => s.exerciseId))
    return (await db.exercises.toArray()).filter((e) => !e.deleted && used.has(e.id)).sort((a, b) => a.name.localeCompare(b.name))
  }, []) ?? []

  return (
    <>
      <Header title="History" />
      <div className="mb-4 grid grid-cols-2 rounded-xl bg-neutral-900 p-1 text-sm">
        {(['sessions', 'exercises'] as const).map((t) => (
          <button key={t} onClick={() => setTab(t)} className={`rounded-lg py-2 capitalize ${tab === t ? 'bg-neutral-700 font-semibold' : 'text-neutral-400'}`}>
            {t}
          </button>
        ))}
      </div>

      {tab === 'sessions' ? (
        sessions.length === 0 ? (
          <p className="py-10 text-center text-neutral-500">No sessions logged yet.</p>
        ) : (
          <div className="space-y-2">
            {sessions.map((s) => {
              const c = setCounts?.get(s.id)
              return (
                <button key={s.id} onClick={() => go('session/' + s.id)} className="block w-full text-left">
                  <Card className="hover:border-neutral-700">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <TypeBadge type={typeOfTemplate(s.templateId)} label={templates.find((t) => t.id === s.templateId)?.name} />
                        <span className="text-sm text-neutral-300">{format(parseISO(s.date), 'EEE d MMM yyyy')}</span>
                      </div>
                      {!s.endedAt && <span className="text-xs text-orange-400">in progress</span>}
                    </div>
                    <p className="mt-2 text-xs text-neutral-500">
                      {c?.sets ?? 0} sets · {Math.round(c?.volume ?? 0).toLocaleString()} kg volume
                      {s.endedAt && ` · ${Math.round((s.endedAt - s.startedAt) / 60000)} min`}
                    </p>
                    {s.remark && <p className="mt-1 line-clamp-2 text-sm text-neutral-400">“{s.remark}”</p>}
                  </Card>
                </button>
              )
            })}
          </div>
        )
      ) : exercises.length === 0 ? (
        <p className="py-10 text-center text-neutral-500">Log some sets to see progress.</p>
      ) : (
        <Card className="divide-y divide-neutral-800 p-0">
          {exercises.map((e) => (
            <button key={e.id} onClick={() => go('history/' + e.id)} className="flex w-full items-center justify-between px-4 py-3 text-left text-sm hover:text-orange-400">
              {e.name}
              <span className="text-neutral-600">›</span>
            </button>
          ))}
        </Card>
      )}
    </>
  )
}
