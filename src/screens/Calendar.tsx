import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { addMonths, eachDayOfInterval, endOfMonth, endOfWeek, format, isSameMonth, parseISO, startOfMonth, startOfWeek } from 'date-fns'
import { db } from '../lib/db'
import { go, useSchedule } from '../lib/hooks'
import { iso, today, TYPE_STYLE, typeOfTemplate } from '../lib/schedule'
import { ROTATION } from '../lib/seed'
import { clearDay, setDay, startSession } from '../lib/actions'
import { Button, Header, Sheet, TypeBadge } from '../components/ui'

export default function Calendar() {
  const [month, setMonth] = useState(() => startOfMonth(new Date()))
  const gridStart = startOfWeek(month, { weekStartsOn: 1 })
  const gridEnd = endOfWeek(endOfMonth(month), { weekStartsOn: 1 })
  const days = eachDayOfInterval({ start: gridStart, end: gridEnd })
  const schedule = useSchedule(iso(gridStart), iso(gridEnd))
  const templates = useLiveQuery(() => db.templates.toArray(), []) ?? []
  const [sel, setSel] = useState<string | null>(null)
  const sessions = useLiveQuery(() => (sel ? db.sessions.where('date').equals(sel).filter((s) => !s.deleted).toArray() : []), [sel]) ?? []
  const t = today()
  const selPlan = sel ? schedule?.get(sel) : undefined
  const tName = (id?: string) => templates.find((x) => x.id === id)?.name ?? id

  return (
    <>
      <Header
        title={format(month, 'MMMM yyyy')}
        right={
          <div className="flex gap-1">
            <Button variant="ghost" onClick={() => setMonth(addMonths(month, -1))} aria-label="Previous month">‹</Button>
            <Button variant="ghost" onClick={() => setMonth(startOfMonth(new Date()))}>Today</Button>
            <Button variant="ghost" onClick={() => setMonth(addMonths(month, 1))} aria-label="Next month">›</Button>
          </div>
        }
      />

      <div className="mb-1 grid grid-cols-7 text-center text-[11px] text-neutral-500">
        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <div key={d}>{d}</div>)}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {days.map((d) => {
          const key = iso(d)
          const p = schedule?.get(key)
          const inMonth = isSameMonth(d, month)
          const style = p && p.source !== 'none' ? TYPE_STYLE[p.type] : null
          return (
            <button
              key={key}
              onClick={() => setSel(key)}
              className={`relative flex aspect-square flex-col items-center justify-center rounded-lg border text-xs ${
                key === t ? 'border-orange-400' : 'border-transparent'
              } ${inMonth ? '' : 'opacity-30'} ${style ? '' : 'bg-neutral-900'}`}
              style={style ? { background: `color-mix(in srgb, ${colorOf(p!.type)} ${p!.source === 'logged' ? 55 : 22}%, #0a0a0a)` } : undefined}
            >
              <span className="font-semibold">{format(d, 'd')}</span>
              {p && p.source !== 'none' && (
                <span className="text-[9px] leading-tight text-neutral-200">{p.templateId ? tName(p.templateId)?.replace(' ', '') : 'Rest'}</span>
              )}
              {p?.source === 'logged' && <span className="absolute right-1 top-0.5 text-[9px]">✓</span>}
              {p?.source === 'manual' && <span className="absolute left-1 top-0.5 h-1.5 w-1.5 rounded-full bg-white/70" />}
            </button>
          )
        })}
      </div>

      <div className="mt-4 flex flex-wrap gap-3 text-xs text-neutral-400">
        <span>Faint = planned</span><span>Solid ✓ = logged</span><span>● = set manually</span>
      </div>
      <p className="mt-2 text-xs text-neutral-500">
        Mark a day as Rest and every following automatic day shifts forward, so no workout is skipped.
      </p>

      <Sheet open={!!sel} onClose={() => setSel(null)} title={sel ? format(parseISO(sel), 'EEEE d MMMM') : ''}>
        {sel && (
          <>
            {selPlan && selPlan.source !== 'none' && (
              <p className="mb-3 text-sm text-neutral-400">
                Currently: <TypeBadge type={selPlan.type} label={selPlan.templateId ? tName(selPlan.templateId) : 'Rest'} />{' '}
                <span className="text-xs">({selPlan.source === 'auto' ? 'automatic' : selPlan.source === 'sunday' ? 'Sunday rest' : selPlan.source})</span>
              </p>
            )}

            {sessions.length > 0 && (
              <div className="mb-4 space-y-2">
                {sessions.map((s) => (
                  <Button key={s.id} variant="outline" className="w-full" onClick={() => go('session/' + s.id)}>
                    Open logged {tName(s.templateId)}
                  </Button>
                ))}
              </div>
            )}

            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-neutral-500">Plan this day as</h3>
            <div className="grid grid-cols-3 gap-2">
              {ROTATION.map((id) => (
                <button
                  key={id}
                  onClick={() => { setDay(sel, typeOfTemplate(id), id); setSel(null) }}
                  className="rounded-xl border border-neutral-800 bg-neutral-950 py-2.5 hover:border-neutral-600"
                >
                  <TypeBadge type={typeOfTemplate(id)} label={tName(id)} />
                </button>
              ))}
              <button
                onClick={() => { setDay(sel, 'rest'); setSel(null) }}
                className="col-span-2 rounded-xl border border-neutral-800 bg-neutral-950 py-2.5 hover:border-neutral-600"
              >
                <TypeBadge type="rest" />
              </button>
              <button
                onClick={() => { clearDay(sel); setSel(null) }}
                className="rounded-xl border border-neutral-800 py-2.5 text-xs text-neutral-300 hover:border-neutral-600"
              >
                Auto
              </button>
            </div>

            {sessions.length === 0 && selPlan?.templateId && sel <= t && (
              <Button
                className="mt-4 w-full"
                onClick={async () => go('session/' + (await startSession(sel, selPlan.templateId!)))}
              >
                Log {tName(selPlan.templateId)} for this day
              </Button>
            )}
          </>
        )}
      </Sheet>
    </>
  )
}

const colorOf = (type: string) => ({ push: '#f97316', pull: '#3b82f6', legs: '#22c55e', rest: '#6b7280' })[type] ?? '#6b7280'
