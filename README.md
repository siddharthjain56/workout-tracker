# Workout Tracker

A personal push / pull / legs logger. It's an installable web app (PWA) that runs on your phone, laptop, or any browser, and works offline at the gym.

- **Hosting:** GitHub Pages (free)
- **Database:** your device (IndexedDB) + optional free **Supabase** Postgres for syncing between devices
- **Cost:** €0

## Features

- **Today:** the planned workout and a Start button. You can also pick a different workout.
- **Session logger:** add as many sets as you like (reps + kg). Your last session's numbers are shown beside each set, and new sets pre-fill from them. There's a remark per exercise and per session, with 🎤 voice dictation.
- **Calendar:** colour-coded month view. Tap a day to set Push A/B, Pull A/B, Legs A/B, Rest or Auto. A rest day shifts later workouts forward.
- **History:** past sessions, plus top-weight and volume charts per exercise.
- **Drop sets:** in the session logger, tap **↘ Drop set** to add drops under your last set; they count toward volume and show in history.
- **Workouts:** add, remove or reorder exercises in each of the six days.
- **PRs:** bench, deadlift and squat out of the box, plus any PR type you add: weight × reps, max reps, time (lower or higher is better), distance, or any number with your own unit.
- **Settings:** cloud sync sign-in, rotation start date, Sunday rest, JSON export/import, reset.

## Run locally

```powershell
npm install
npm run dev
```

Open http://localhost:5173.

---

## 1. Put it on GitHub Pages (free)

1. Create a **public** repository on github.com called `workout-tracker` (Pages is free for public repos; your workout data is never stored in the repo).
2. Push this folder:

   ```powershell
   git config --global user.name "Your Name"
   git config --global user.email "<your-github-noreply-email>"
   git add -A
   git commit -m "Workout tracker"
   git branch -M main
   git remote add origin https://github.com/<your-username>/workout-tracker.git
   git push -u origin main
   ```

   Tip: your private-safe noreply email is on github.com → Settings → Emails.
3. On GitHub: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
4. The **Deploy to GitHub Pages** workflow runs on every push to `main`. After about a minute the app is live at
   `https://<your-username>.github.io/workout-tracker/`

### Install on your phone

- **Android (Chrome):** open the URL → ⋮ → *Add to Home screen / Install app*.
- **iPhone (Safari):** open the URL → Share → *Add to Home Screen*.

That alone gives you a working offline app. Data stays on that device; use **Settings → Export JSON** for backups.

## 2. Add free cloud sync with Supabase (optional, recommended)

This lets your phone and laptop share the same workouts.

1. Sign up at https://supabase.com (free plan) and create a project (any name; pick a region near you).
2. In the project: **SQL Editor → New query**, paste the contents of [`supabase/schema.sql`](supabase/schema.sql), and click **Run**.
3. **Authentication → URL Configuration:** set **Site URL** to `https://<your-username>.github.io/workout-tracker/` (so email-confirmation links open your app).
4. **Project Settings → API:** copy the **Project URL** and the **anon public** key.
5. On GitHub: repo **Settings → Secrets and variables → Actions → Variables tab → New repository variable**, and add:
   - `VITE_SUPABASE_URL` = the Project URL
   - `VITE_SUPABASE_ANON_KEY` = the anon public key

   These two values are designed to be public; Row Level Security in `schema.sql` makes sure only you can read your rows.
6. **Actions → Deploy to GitHub Pages → Run workflow** (or just push again).
7. In the app, go to **Settings → Cloud sync → Create account**. Confirm the email, then sign in on each device.

For local development with sync, copy `.env.example` to `.env.local` and fill in the same two values.

### How sync works

- The app is **local-first**. Everything is saved to the device instantly, and logging works with no signal.
- When online and signed in, changes upload about 2 seconds after you make them. The app also pulls updates every minute, when it reopens, and when the connection returns.
- If the same record is edited on two devices, the most recent edit wins.
- Supabase's free plan pauses a project after a week with no activity. Opening the app (which syncs) counts as activity; if it does get paused, click **Restore** in the Supabase dashboard. Your local data is unaffected either way.

## Rotation rules

Push A → Pull A → Legs A → Push B → Pull B → Legs B → repeat, starting on the date in Settings.

Each day is decided in this order:

1. A **logged session** on that day.
2. A **manual choice** from the calendar.
3. **Sunday rest** (if enabled).
4. The next workout in the rotation.

Rest days don't use up a rotation slot, so marking a day as Rest pushes the following workouts forward. After a logged or manually chosen workout, the rotation continues from that workout.

## Voice remarks

Tap 🎤 in any remark box. This works in Chrome (Android/desktop) and Edge. On iPhone, support depends on the iOS version; typing always works.

## Tech

React 18 + TypeScript + Vite 6 · Tailwind CSS · Dexie (IndexedDB) · vite-plugin-pwa · date-fns · Supabase JS.
