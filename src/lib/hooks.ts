import { useEffect, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type DayPlan, type Session, type Settings } from './db'
import { computeSchedule, type PlannedDay } from './schedule'
import { getSyncState, subscribeSync, type SyncState } from './sync'

/* ---------- tiny hash router (works on GitHub Pages without 404 tricks) ---------- */

export function useRoute(): string[] {
  const parse = () => location.hash.replace(/^#\/?/, '').split('/').filter(Boolean)
  const [parts, setParts] = useState(parse)
  useEffect(() => {
    const f = () => {
      setParts(parse())
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', f)
    return () => window.removeEventListener('hashchange', f)
  }, [])
  return parts
}
export const go = (path: string) => {
  location.hash = '#/' + path.replace(/^\//, '')
}

/* ---------- data ---------- */

export const DEFAULT_SETTINGS: Settings = { id: 'main', rotationStart: '2026-01-01', sundayRest: true, updatedAt: 0 }

export function useSettings(): Settings {
  return useLiveQuery(() => db.settings.get('main'), []) ?? DEFAULT_SETTINGS
}

export function useSchedule(from: string, to: string): Map<string, PlannedDay> | undefined {
  return useLiveQuery(async () => {
    const settings = (await db.settings.get('main')) ?? DEFAULT_SETTINGS
    const overrides = new Map<string, DayPlan>()
    ;(await db.dayPlans.toArray()).filter((d) => !d.deleted).forEach((d) => overrides.set(d.id, d))
    const logged = new Map<string, Session>()
    ;(await db.sessions.toArray())
      .filter((s) => !s.deleted)
      .sort((a, b) => a.startedAt - b.startedAt)
      .forEach((s) => {
        if (!logged.has(s.date)) logged.set(s.date, s)
      })
    return computeSchedule({ start: settings.rotationStart, from, to, overrides, logged, sundayRest: settings.sundayRest })
  }, [from, to])
}

export function useSyncState(): SyncState {
  const [s, setS] = useState(getSyncState)
  useEffect(() => subscribeSync(setS), [])
  return s
}

/* ---------- voice dictation (Web Speech API) ---------- */

type SR = {
  lang: string
  interimResults: boolean
  continuous: boolean
  start(): void
  stop(): void
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null
  onend: (() => void) | null
  onerror: ((e: { error: string }) => void) | null
}
const SRClass: (new () => SR) | undefined =
  (window as unknown as { SpeechRecognition?: new () => SR }).SpeechRecognition ??
  (window as unknown as { webkitSpeechRecognition?: new () => SR }).webkitSpeechRecognition

export const speechSupported = !!SRClass

/** Starts dictation; each final phrase is passed to onText. */
export function useDictation(onText: (text: string) => void) {
  const [listening, setListening] = useState(false)
  const rec = useRef<SR | null>(null)
  const cb = useRef(onText)
  cb.current = onText

  useEffect(() => () => rec.current?.stop(), [])

  const toggle = () => {
    if (!SRClass) return
    if (listening) {
      rec.current?.stop()
      return
    }
    const r = new SRClass()
    r.lang = navigator.language || 'en-US'
    r.interimResults = false
    r.continuous = true
    r.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i]
        if (res.isFinal) cb.current(res[0].transcript.trim())
      }
    }
    r.onend = () => setListening(false)
    r.onerror = () => setListening(false)
    rec.current = r
    r.start()
    setListening(true)
  }
  return { listening, toggle, supported: speechSupported }
}
