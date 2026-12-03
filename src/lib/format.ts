import type { SetEntry } from './db'

const pair = (reps: number | null | undefined, kg: number | null | undefined) => `${reps ?? '–'}×${kg ?? '–'}`

/** "10×80" or, with drops, "10×80 ↘ 8×60 ↘ 6×40". */
export const fmtSet = (s: Pick<SetEntry, 'reps' | 'weightKg' | 'drops'>) =>
  [pair(s.reps, s.weightKg), ...(s.drops ?? []).map((d) => pair(d.reps, d.weightKg))].join(' ↘ ')

/** reps × kg for the set plus all its drops. */
export const setVolume = (s: Pick<SetEntry, 'reps' | 'weightKg' | 'drops'>) =>
  (s.reps ?? 0) * (s.weightKg ?? 0) + (s.drops ?? []).reduce((v, d) => v + (d.reps ?? 0) * (d.weightKg ?? 0), 0)

/** Round down to the nearest 2.5 kg plate step. */
export const roundPlate = (kg: number) => Math.max(0, Math.floor(kg / 2.5) * 2.5)
