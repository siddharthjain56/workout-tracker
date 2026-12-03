import { addDays, format, isSunday, parseISO, differenceInCalendarDays } from 'date-fns'
import type { DayPlan, DayType, Session } from './db'
import { ROTATION } from './seed'

export const iso = (d: Date) => format(d, 'yyyy-MM-dd')
export const today = () => iso(new Date())

export interface PlannedDay {
  date: string
  type: DayType
  templateId?: string
  source: 'logged' | 'manual' | 'sunday' | 'auto' | 'none'
}

export const typeOfTemplate = (templateId: string): DayType =>
  templateId.startsWith('Push') ? 'push' : templateId.startsWith('Pull') ? 'pull' : 'legs'

/**
 * Walk forward from the rotation start date and work out each day.
 * Priority per day: logged session > manual override > Sunday rest > next in rotation.
 * Rest days don't consume a rotation slot, so inserting a rest pushes later workouts forward.
 * A logged or manually chosen workout sets the rotation to continue after that template.
 */
export function computeSchedule(opts: {
  start: string
  from: string
  to: string
  overrides: Map<string, DayPlan>
  logged: Map<string, Session>
  sundayRest: boolean
}): Map<string, PlannedDay> {
  const out = new Map<string, PlannedDay>()
  const start = parseISO(opts.start)
  const to = parseISO(opts.to)
  const from = parseISO(opts.from)
  let idx = 0
  const span = differenceInCalendarDays(to, start)

  for (let i = 0; i <= span; i++) {
    const d = addDays(start, i)
    const key = iso(d)
    let day: PlannedDay
    const session = opts.logged.get(key)
    const ov = opts.overrides.get(key)

    if (session) {
      day = { date: key, type: typeOfTemplate(session.templateId), templateId: session.templateId, source: 'logged' }
    } else if (ov) {
      day = { date: key, type: ov.type, templateId: ov.type === 'rest' ? undefined : ov.templateId, source: 'manual' }
    } else if (opts.sundayRest && isSunday(d)) {
      day = { date: key, type: 'rest', source: 'sunday' }
    } else {
      const t = ROTATION[idx % ROTATION.length]
      day = { date: key, type: typeOfTemplate(t), templateId: t, source: 'auto' }
    }

    if (day.templateId) {
      const pos = ROTATION.indexOf(day.templateId)
      idx = pos >= 0 ? pos + 1 : idx + 1
    }
    if (d >= from) out.set(key, day)
  }

  // Days before the start date get no plan.
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const key = iso(d)
    if (!out.has(key)) {
      const s = opts.logged.get(key)
      out.set(key, s
        ? { date: key, type: typeOfTemplate(s.templateId), templateId: s.templateId, source: 'logged' }
        : { date: key, type: 'rest', source: 'none' })
    }
  }
  return out
}

export const TYPE_STYLE: Record<DayType, { bg: string; text: string; label: string }> = {
  push: { bg: 'bg-push', text: 'text-push', label: 'Push' },
  pull: { bg: 'bg-pull', text: 'text-pull', label: 'Pull' },
  legs: { bg: 'bg-legs', text: 'text-legs', label: 'Legs' },
  rest: { bg: 'bg-rest', text: 'text-rest', label: 'Rest' },
}
