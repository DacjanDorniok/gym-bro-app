# Gym Bro

A workout tracker built from the Gym Bro high-fidelity prototype in Figma (Neon Grid style guide).
It's a Progressive Web App: install it on an iPhone from Safari and it runs full-screen and offline, like a native app.

**Live app:** https://dacjandorniok.github.io/gym-bro-app/

## Features
- Email and password accounts (Supabase Auth), password reset by email
- Trainings: create, edit, reorder, duplicate, share, plan weekdays (weekly or every 2 weeks), start from any exercise
- Rest timer per training, plus an individual rest time for single exercises (for example 5 min for deadlifts, 90 s for the rest)
- Exercise library (40 starters + your own), search and muscle filters, progress chart, history, PRs
- Live training: big weight/reps steppers, set list, rest countdown with sound, add/skip sets, switch exercises, minimise to a live bar
- Summary with duration, volume, sets and new records
- Statistics: overview (week/month/year), body weight and measurements, biggest gains and records, per-exercise progress, training calendar
- Import a training from text, export and restore a JSON backup
- Local-first: everything saves on the phone instantly and syncs to the cloud when online

## Install on iPhone
1. Open the live link in **Safari**.
2. Tap **Share**, then **Add to Home Screen**, then **Add**.
3. Open Gym Bro from the Home Screen and create your account.

## Android app
`android/` is a small native shell around this web app. It adds a home screen widget and lock screen controls (Figma frames W1–W3): log sets, change weight and reps, see and extend the rest time. The app loads the live site, so web updates reach it without a new APK; only changes in `android/` need one.
- Pushing to the `android-app` branch builds it, tests it on an emulator and puts the unsigned APK and screenshots on the `android-build` branch.
- `android/tools/resources.py` generates fonts, icons, button shapes and widget layouts from the web app's sources.
- `src/native.tsx` is the bridge. The signing key is not in this repository.

## Development
```bash
npm install
npm run dev      # local dev server
npm run build    # production build in dist/
```
Pushing to `main` builds the app and publishes it to the `gh-pages` branch (GitHub Pages).

## Rest time in the data model
`Plan.rest` and `Session.rest` hold the default in seconds (0 = timer off). `PlanItem.rest` and `SessionEntry.rest` are optional and override it for one exercise; `restFor()` in `src/lib/util.ts` resolves the two.

## Backend
The Supabase project URL and publishable key are in `src/config.ts`. They are public by design, because every row is protected by row-level security.
Run `supabase/setup.sql` once in the Supabase SQL editor to create the `gb_records` table and its policies.
