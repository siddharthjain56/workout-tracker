import { useEffect, useRef, useState, type ReactNode, type ButtonHTMLAttributes } from 'react'
import type { DayType } from '../lib/db'
import { TYPE_STYLE } from '../lib/schedule'
import { useDictation } from '../lib/hooks'

export function Button({
  variant = 'primary',
  className = '',
  ...p
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'ghost' | 'danger' | 'outline' }) {
  const v = {
    primary: 'bg-orange-500 text-black hover:bg-orange-400 font-semibold',
    ghost: 'bg-transparent hover:bg-neutral-800 text-neutral-200',
    outline: 'border border-neutral-700 hover:bg-neutral-800 text-neutral-100',
    danger: 'bg-red-600/90 hover:bg-red-500 text-white',
  }[variant]
  return <button {...p} className={`rounded-xl px-4 py-2.5 text-sm transition active:scale-[.98] disabled:opacity-40 ${v} ${className}`} />
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-2xl border border-neutral-800 bg-neutral-900 p-4 ${className}`}>{children}</div>
}

export function TypeBadge({ type, label }: { type: DayType; label?: string }) {
  const s = TYPE_STYLE[type]
  return <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold text-black ${s.bg}`}>{label ?? s.label}</span>
}

export function Header({ title, right, back }: { title: string; right?: ReactNode; back?: () => void }) {
  return (
    <header className="sticky top-0 z-10 -mx-4 mb-4 flex items-center gap-2 border-b border-neutral-900 bg-neutral-950/90 px-4 pb-3 pt-[max(12px,env(safe-area-inset-top))] backdrop-blur">
      {back && (
        <button onClick={back} className="-ml-2 rounded-lg px-2 py-1 text-xl text-neutral-300" aria-label="Back">
          ‹
        </button>
      )}
      <h1 className="flex-1 truncate text-lg font-bold">{title}</h1>
      {right}
    </header>
  )
}

/** Bottom sheet modal. */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60" onClick={onClose}>
      <div
        className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-t-3xl border-t border-neutral-800 bg-neutral-900 p-5 pb-[max(20px,env(safe-area-inset-bottom))]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-bold">{title}</h2>
          <button onClick={onClose} className="text-2xl leading-none text-neutral-400" aria-label="Close">
            ×
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

/** Textarea with a mic button. Saves (debounced) through onSave. */
export function RemarkBox({ value, onSave, placeholder }: { value: string; onSave: (t: string) => void; placeholder?: string }) {
  const [text, setText] = useState(value)
  const focused = useRef(false)
  const timer = useRef<ReturnType<typeof setTimeout>>()
  const latest = useRef(text)
  latest.current = text

  // Accept updates from sync while the user isn't typing.
  useEffect(() => {
    if (!focused.current) setText(value)
  }, [value])

  const change = (t: string) => {
    setText(t)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => onSave(t), 600)
  }
  const { listening, toggle, supported } = useDictation((phrase) => {
    const cur = latest.current
    change(cur ? `${cur}${/[\s]$/.test(cur) ? '' : ' '}${phrase}` : phrase)
  })

  return (
    <div className="relative">
      <textarea
        value={text}
        onChange={(e) => change(e.target.value)}
        onFocus={() => (focused.current = true)}
        onBlur={() => {
          focused.current = false
          clearTimeout(timer.current)
          if (text !== value) onSave(text)
        }}
        rows={2}
        placeholder={placeholder}
        className="w-full resize-none rounded-xl border border-neutral-800 bg-neutral-950 px-3 py-2 pr-12 text-sm placeholder:text-neutral-600 focus:border-orange-500 focus:outline-none"
      />
      {supported && (
        <button
          type="button"
          onClick={toggle}
          aria-label={listening ? 'Stop dictation' : 'Dictate'}
          className={`absolute right-2 top-2 grid h-8 w-8 place-items-center rounded-full ${listening ? 'animate-pulse bg-red-600 text-white' : 'bg-neutral-800 text-neutral-300'}`}
        >
          <MicIcon />
        </button>
      )}
    </div>
  )
}

const MicIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
    <rect x="9" y="2" width="6" height="12" rx="3" />
    <path d="M5 10a7 7 0 0 0 14 0M12 17v5" />
  </svg>
)

/** Numeric field that keeps its own text so typing "12." doesn't get mangled. */
export function NumField({ value, onChange, placeholder, step }: { value: number | null; onChange: (n: number | null) => void; placeholder: string; step?: string }) {
  const [text, setText] = useState(value == null ? '' : String(value))
  return (
    <input
      inputMode="decimal"
      type="text"
      value={text}
      step={step}
      placeholder={placeholder}
      onFocus={(e) => e.target.select()}
      onChange={(e) => {
        const t = e.target.value.replace(',', '.')
        if (!/^\d*\.?\d*$/.test(t)) return
        setText(t)
        onChange(t === '' || t === '.' ? null : Number(t))
      }}
      className="w-full rounded-lg border border-neutral-800 bg-neutral-950 px-2 py-2 text-center text-base tabular-nums focus:border-orange-500 focus:outline-none"
    />
  )
}

/** Minimal SVG line chart. */
export function LineChart({ points, unit, color = '#f97316' }: { points: { label: string; value: number }[]; unit: string; color?: string }) {
  if (points.length === 0) return <p className="py-6 text-center text-sm text-neutral-500">No data yet</p>
  const W = 320, H = 140, P = 24
  const vals = points.map((p) => p.value)
  const min = Math.min(...vals), max = Math.max(...vals)
  const span = max - min || 1
  const x = (i: number) => (points.length === 1 ? W / 2 : P + (i * (W - 2 * P)) / (points.length - 1))
  const y = (v: number) => H - P - ((v - min) / span) * (H - 2 * P)
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(i)},${y(p.value)}`).join(' ')
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full">
      <text x={4} y={14} className="fill-neutral-500 text-[10px]">{`${max} ${unit}`}</text>
      <text x={4} y={H - 4} className="fill-neutral-500 text-[10px]">{`${min} ${unit}`}</text>
      <path d={d} fill="none" stroke={color} strokeWidth={2.5} strokeLinejoin="round" />
      {points.map((p, i) => (
        <circle key={i} cx={x(i)} cy={y(p.value)} r={3.5} fill={color}>
          <title>{`${p.label}: ${p.value} ${unit}`}</title>
        </circle>
      ))}
    </svg>
  )
}
