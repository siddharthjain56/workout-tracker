import { useRoute } from './lib/hooks'
import Today from './screens/Today'
import SessionLogger from './screens/SessionLogger'
import Calendar from './screens/Calendar'
import History from './screens/History'
import ExerciseProgress from './screens/ExerciseProgress'
import Templates from './screens/Templates'
import SettingsScreen from './screens/Settings'
import PRs from './screens/PRs'

const TABS = [
  { path: '', label: 'Today', icon: 'M3 12l9-9 9 9M5 10v10h14V10' },
  { path: 'calendar', label: 'Calendar', icon: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4' },
  { path: 'history', label: 'History', icon: 'M4 19V9M10 19V5M16 19v-7M22 19H2' },
  { path: 'workouts', label: 'Workouts', icon: 'M5 6h14M5 12h14M5 18h9' },
  { path: 'prs', label: 'PRs', icon: 'M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4zM7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3' },
  { path: 'settings', label: 'Settings', icon: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z' },
]

export default function App() {
  const [page, a] = useRoute()

  let screen
  switch (page) {
    case 'session': screen = <SessionLogger id={a} />; break
    case 'calendar': screen = <Calendar />; break
    case 'history': screen = a ? <ExerciseProgress exerciseId={a} /> : <History />; break
    case 'workouts':
    case 'templates': screen = <Templates />; break
    case 'settings': screen = <SettingsScreen />; break
    case 'prs': screen = <PRs />; break
    default: screen = <Today />
  }
  const active = page === 'session' ? '' : page === 'templates' ? 'workouts' : page ?? ''

  return (
    <div className="mx-auto min-h-screen max-w-lg px-4 pb-28">
      {screen}
      <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-neutral-900 bg-neutral-950/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
        <div className="mx-auto flex max-w-lg">
          {TABS.map((t) => (
            <a
              key={t.path}
              href={'#/' + t.path}
              className={`flex flex-1 flex-col items-center gap-1 py-2.5 text-[11px] ${active === t.path ? 'text-orange-400' : 'text-neutral-500'}`}
            >
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d={t.icon} />
              </svg>
              {t.label}
            </a>
          ))}
        </div>
      </nav>
    </div>
  )
}
