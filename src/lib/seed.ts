import { format } from 'date-fns'
import { db, type PRType, type Exercise, type Template, type WorkoutType } from './db'

// Deterministic ids so two devices seeding independently don't create duplicates when they sync.
const EX: Record<string, string> = {
  'incline-db-press': 'Incline dumbbell press',
  'flat-bench-press': 'Flat bench press',
  'lateral-raises': 'Lateral raises',
  'vbar-pushdown': 'V-bar tricep pushdown',
  'skull-crushers': 'Skull crushers',
  'pec-deck': 'Pec deck fly',
  'ohp': 'Overhead shoulder press',
  'deadlift': 'Deadlift',
  'neutral-lat-pulldown': 'Neutral-grip lat pulldown',
  'straight-lat-pulldown': 'Lat pulldown (straight bar)',
  'tbar-row': 'T-bar row',
  'bicep-curls': 'Bicep curls',
  'hammer-curls': 'Hammer curls',
  'rows': 'Rows',
  'face-pulls': 'Face pulls',
  'forearm-curls': 'Forearm curls',
  'reverse-forearm-curls': 'Reverse forearm curls',
  'hack-squat': 'Hack squat',
  'barbell-squat': 'Barbell squat',
  'hamstring-curl': 'Hamstring curl (machine)',
  'adductor-abductor': 'Adductor / abductor (machine)',
  'lunges': 'Lunges',
  'hip-thrusts': 'Hip thrusts',
  'ab-crunches': 'Ab crunches (machine)',
  'leg-extension': 'Leg extension (machine)',
  'leg-raises': 'Leg raises',
}

const pushTail = ['lateral-raises', 'vbar-pushdown', 'skull-crushers', 'pec-deck', 'ohp']
const pullTail = ['bicep-curls', 'hammer-curls', 'rows', 'face-pulls', 'forearm-curls', 'reverse-forearm-curls']

const TEMPLATES: { id: string; name: string; type: WorkoutType; exerciseIds: string[] }[] = [
  { id: 'PushA', name: 'Push A', type: 'push', exerciseIds: ['incline-db-press', ...pushTail] },
  { id: 'PullA', name: 'Pull A', type: 'pull', exerciseIds: ['deadlift', 'neutral-lat-pulldown', ...pullTail] },
  { id: 'LegsA', name: 'Legs A', type: 'legs', exerciseIds: ['hack-squat', 'hamstring-curl', 'adductor-abductor', 'lunges', 'ab-crunches', 'leg-extension', 'leg-raises'] },
  { id: 'PushB', name: 'Push B', type: 'push', exerciseIds: ['flat-bench-press', ...pushTail] },
  { id: 'PullB', name: 'Pull B', type: 'pull', exerciseIds: ['straight-lat-pulldown', 'tbar-row', ...pullTail] },
  { id: 'LegsB', name: 'Legs B', type: 'legs', exerciseIds: ['barbell-squat', 'hamstring-curl', 'adductor-abductor', 'hip-thrusts', 'ab-crunches', 'leg-extension', 'leg-raises'] },
]

export const ROTATION = TEMPLATES.map((t) => t.id)

/** Insert defaults that don't exist yet. updatedAt 0 + not dirty: any synced copy wins. */
export async function seed() {
  // Settings: updatedAt 0 but dirty, so the first device to sync sets the shared rotation start;
  // other devices pull that first (sync pulls before it pushes) and adopt it.
  if (!(await db.settings.get('main'))) {
    await db.settings.add({ id: 'main', rotationStart: format(new Date(), 'yyyy-MM-dd'), sundayRest: true, updatedAt: 0, dirty: 1 })
  }
  // Default PR types. Same ids as the first PR version, so PRs already recorded keep working.
  const defaultPRTypes: PRType[] = [
    { id: 'bench', name: 'Bench press', kind: 'weight', exerciseId: 'flat-bench-press', order: 0, updatedAt: 0, dirty: 0 },
    { id: 'deadlift', name: 'Deadlift', kind: 'weight', exerciseId: 'deadlift', order: 1, updatedAt: 0, dirty: 0 },
    { id: 'squat', name: 'Squat', kind: 'weight', exerciseId: 'barbell-squat', order: 2, updatedAt: 0, dirty: 0 },
  ]
  const havePT = new Set((await db.prTypes.bulkGet(defaultPRTypes.map((p) => p.id))).filter(Boolean).map((p) => p!.id))
  const newPT = defaultPRTypes.filter((p) => !havePT.has(p.id))
  if (newPT.length) await db.prTypes.bulkAdd(newPT)

  await db.transaction('rw', db.exercises, db.templates, async () => {
    const exIds = Object.keys(EX)
    const haveEx = new Set((await db.exercises.bulkGet(exIds)).filter(Boolean).map((e) => e!.id))
    const newEx: Exercise[] = exIds.filter((id) => !haveEx.has(id)).map((id) => ({ id, name: EX[id], updatedAt: 0, dirty: 0 }))
    if (newEx.length) await db.exercises.bulkAdd(newEx)

    const haveT = new Set((await db.templates.bulkGet(ROTATION)).filter(Boolean).map((t) => t!.id))
    const newT: Template[] = TEMPLATES.filter((t) => !haveT.has(t.id)).map((t) => ({ ...t, updatedAt: 0, dirty: 0 }))
    if (newT.length) await db.templates.bulkAdd(newT)
  })
}
