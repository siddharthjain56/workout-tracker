import { useRef, useState } from 'react'
import { formatDistanceToNow } from 'date-fns'
import { db, save } from '../lib/db'
import { useSettings, useSyncState } from '../lib/hooks'
import { exportJSON, importJSON, resetDevice } from '../lib/actions'
import { signIn, signOut, signUp, syncAvailable, syncNow } from '../lib/sync'
import { today } from '../lib/schedule'
import { Button, Card, Header, Sheet } from '../components/ui'

export default function SettingsScreen() {
  const settings = useSettings()
  const [msg, setMsg] = useState<string | null>(null)
  const [confirmReset, setConfirmReset] = useState(false)
  const file = useRef<HTMLInputElement>(null)

  const update = async (patch: Partial<typeof settings>) => {
    const cur = (await db.settings.get('main')) ?? settings
    await save(db.settings, { ...cur, ...patch })
  }

  const doExport = async () => {
    const blob = new Blob([await exportJSON()], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `workouts-${today()}.json`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  const doImport = async (f: File) => {
    try {
      await importJSON(await f.text())
      setMsg('Backup imported.')
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Import failed.')
    }
  }

  return (
    <>
      <Header title="Settings" />

      <CloudCard />

      <Card className="mb-4 space-y-4">
        <h3 className="font-semibold">Rotation</h3>
        <label className="flex items-center justify-between gap-3 text-sm">
          <span>
            Rotation starts on
            <span className="block text-xs text-neutral-500">Push A is planned for this date, then Pull A, Legs A…</span>
          </span>
          <input
            type="date"
            value={settings.rotationStart}
            onChange={(e) => e.target.value && update({ rotationStart: e.target.value })}
            className="rounded-lg border border-neutral-800 bg-neutral-950 px-2 py-1.5"
          />
        </label>
        <label className="flex items-center justify-between text-sm">
          <span>Sundays are rest days</span>
          <input type="checkbox" checked={settings.sundayRest} onChange={(e) => update({ sundayRest: e.target.checked })} className="h-5 w-5 accent-orange-500" />
        </label>
        <p className="text-xs text-neutral-500">Units: kg</p>
      </Card>

      <Card className="mb-4 space-y-3">
        <h3 className="font-semibold">Backup</h3>
        <div className="grid grid-cols-2 gap-2">
          <Button variant="outline" onClick={doExport}>Export JSON</Button>
          <Button variant="outline" onClick={() => file.current?.click()}>Import JSON</Button>
        </div>
        <input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => e.target.files?.[0] && doImport(e.target.files[0])} />
        {msg && <p className="text-sm text-neutral-400">{msg}</p>}
      </Card>

      <Card className="mb-4">
        <h3 className="mb-2 font-semibold">Reset</h3>
        <Button variant="danger" className="w-full" onClick={() => setConfirmReset(true)}>Clear data on this device</Button>
      </Card>

      <Sheet open={confirmReset} onClose={() => setConfirmReset(false)} title="Clear this device?">
        <p className="mb-4 text-sm text-neutral-400">
          All workouts stored on this device will be removed. If you're signed in to cloud sync, your data downloads again from the cloud.
          Otherwise it's gone, so export a backup first.
        </p>
        <Button variant="danger" className="w-full" onClick={async () => { await resetDevice(); setConfirmReset(false); setMsg('Device cleared.') }}>
          Clear
        </Button>
      </Sheet>

      <p className="pb-4 text-center text-xs text-neutral-600">Workout Tracker · data stored on this device{syncAvailable ? ' + Supabase' : ''}</p>
    </>
  )
}

function CloudCard() {
  const sync = useSyncState()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<string | null>(null)

  if (!syncAvailable) {
    return (
      <Card className="mb-4">
        <h3 className="mb-1 font-semibold">Cloud sync</h3>
        <p className="text-sm text-neutral-400">Not configured. Data stays on this device. See the README to connect a free Supabase database.</p>
      </Card>
    )
  }

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true)
    setNote(null)
    try {
      await fn()
    } catch (e) {
      setNote(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  if (sync.user) {
    return (
      <Card className="mb-4 space-y-3">
        <h3 className="font-semibold">Cloud sync</h3>
        <p className="text-sm text-neutral-300">Signed in as <b>{sync.user.email}</b></p>
        <p className="text-xs text-neutral-500">
          {sync.syncing ? 'Syncing…' : sync.lastSync ? `Last synced ${formatDistanceToNow(sync.lastSync, { addSuffix: true })}` : 'Not synced yet'}
          {!navigator.onLine && ' · offline, will sync when back online'}
        </p>
        {sync.error && <p className="text-xs text-red-400">Sync error: {sync.error}</p>}
        <div className="grid grid-cols-2 gap-2">
          <Button variant="outline" disabled={sync.syncing} onClick={() => syncNow()}>Sync now</Button>
          <Button variant="ghost" onClick={() => run(signOut)}>Sign out</Button>
        </div>
      </Card>
    )
  }

  return (
    <Card className="mb-4 space-y-3">
      <h3 className="font-semibold">Cloud sync</h3>
      <p className="text-xs text-neutral-500">Sign in to sync workouts between your phone and other devices.</p>
      <input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email"
        className="w-full rounded-xl border border-neutral-800 bg-neutral-950 px-3 py-2.5 focus:border-orange-500 focus:outline-none" />
      <input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password (min 6 characters)"
        className="w-full rounded-xl border border-neutral-800 bg-neutral-950 px-3 py-2.5 focus:border-orange-500 focus:outline-none" />
      <div className="grid grid-cols-2 gap-2">
        <Button disabled={busy || !email || !password} onClick={() => run(() => signIn(email, password))}>Sign in</Button>
        <Button
          variant="outline"
          disabled={busy || !email || password.length < 6}
          onClick={() => run(async () => {
            const needsConfirm = await signUp(email, password)
            setNote(needsConfirm ? 'Check your email to confirm the account, then sign in here.' : 'Account created.')
          })}
        >
          Create account
        </Button>
      </div>
      {note && <p className="text-sm text-neutral-400">{note}</p>}
    </Card>
  )
}
