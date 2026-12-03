import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { addDays, format, parseISO } from 'date-fns'
import { db } from '../lib/db'
import { go, useSchedule } from '../lib/hooks'
import { iso, today, typeOfTemplate } from '../lib/schedule'
import { ROTATION } from '../lib/seed'
import { startSession } from '../lib/actions'
import { Button, Card, Header, Sheet, TypeBadge } from '../components/ui'

export default function Today() {
  const date = today()
  const end = iso(addDays(new Date(), 6))
  const schedule = useSchedule(date, end)
  const plan = schedule?.get(date)
  const [pick, setPick] = useState(false)

  const templates = useLiveQuery(() => db.templates.toArray(), []) ?? []
  const exercises = useLiveQuery(() => db.exercises.toArray(), []) ?? []
  const exName = (id: string) => exercises.find((e) => e.id === id)?.name ?? id
  const todaysSessions = useLiveQuery(() => db.sessions.where('date').equals(date).filter((s) => !s.deleted).toArray(), [date]) ?? []
  const open = todaysSessions.find((s) => !s.endedAt)
  const done = todaysSessions.filter((s) => s.endedAt)

  const template = templates.find((t) => t.id === plan?.templateId)

  const begin = async (templateId: string) => {
    const id = await startSession(date, templateId)
    go('session/' + id)
  }

  return (
    <>
      <Header title={format(new Date(), 'EEEE, d MMM')} />

      {open && (
        <Card className="mb-4 border-orange-500/50">
          <p className="mb-3 text-sm text-neutral-300">
            Session in progress: <b>{templates.find((t) => t.id === open.templateId)?.name}</b>
          </p>
          <Button className="w-full" onClick={() => go('session/' + open.id)}>
            Continue session
          </Button>
        </Card>
      )}

      {done.map((s) => (
        <Card key={s.id} className="mb-4">
          <div className="flex items-center justify-between">
            <p className="text-sm">
              ✅ Done: <b>{templates.find((t) => t.id === s.templateId)?.name}</b>
            </p>
            <Button variant="ghost" onClick={() => go('session/' + s.id)}>
              View
            </Button>
          </div>
        </Card>
      ))}

      {!open && !done.length && (
        <Card className="mb-4">
          {plan?.type === 'rest' || !template ? (
            <div className="py-4 text-center">
              <div className="mb-2"><TypeBadge type="rest" /></div>
              <p className="text-neutral-400">Rest day. Recover well.</p>
            </div>
          ) : (
            <>
              <div className="mb-3 flex items-center gap-2">
                <TypeBadge type={template.type} label={template.name} />
                {plan?.source === 'manual' && <span className="text-xs text-neutral-500">set manually</span>}
              </div>
              <ol className="mb-4 space-y-1.5 text-sm text-neutral-300">
                {template.exerciseIds.map((id, i) => (
                  <li key={id}>
                    <span className="mr-2 text-neutral-600">{i + 1}.</span>
                    {exName(id)}
                  </li>
                ))}
              </ol>
              <Button className="w-full py-3 text-base" onClick={() => begin(template.id)}>
                Start session
              </Button>
            </>
          )}
          <button onClick={() => setPick(true)} className="mt-3 w-full text-center text-sm text-neutral-400 underline-offset-2 hover:underline">
            Train something else today
          </button>
        </Card>
      )}

      <h2 className="mb-2 mt-6 text-sm font-semibold text-neutral-400">Coming up</h2>
      <Card className="divide-y divide-neutral-800 p-0">
        {schedule &&
          [...schedule.values()].slice(1).map((d) => (
            <div key={d.date} className="flex items-center justify-between px-4 py-2.5 text-sm">
              <span className="text-neutral-300">{format(parseISO(d.date), 'EEE d MMM')}</span>
              <TypeBadge type={d.type} label={d.templateId ? templates.find((t) => t.id === d.templateId)?.name : 'Rest'} />
            </div>
          ))}
      </Card>

      <Sheet open={pick} onClose={() => setPick(false)} title="Start a different workout">
        <div className="grid grid-cols-2 gap-2">
          {ROTATION.map((id) => (
            <button
              key={id}
              onClick={() => begin(id)}
              className="rounded-xl border border-neutral-800 bg-neutral-950 p-3 text-left hover:border-neutral-600"
            >
              <TypeBadge type={typeOfTemplate(id)} label={templates.find((t) => t.id === id)?.name ?? id} />
            </button>
          ))}
        </div>
        <p className="mt-3 text-xs text-neutral-500">The rotation continues from whatever you log today.</p>
      </Sheet>
    </>
  )
}
