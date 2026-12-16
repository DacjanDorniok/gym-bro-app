# Gym Bro

A workout tracker built from the Gym Bro high-fidelity prototype in Figma (Neon Grid style guide).
It's a Progressive Web App: install it on an iPhone from Safari and it runs full-screen and offline, like a native app.

**Live app:** https://dacjandorniok.github.io/gym-bro-app/

## Features
- Email and password accounts (Supabase Auth), password reset by email
- Trainings: create, edit, reorder, duplicate, share, plan weekdays, rest timer
- Exercise library (40 starters + your own), search and muscle filters, progress chart, history, PRs
- Live training: big weight/reps steppers, set list, rest countdown with sound, add/skip sets, switch exercises, minimise to a live bar
- Summary with duration, volume, sets and new records
- Statistics: overview (week/month/year), body weight, per-exercise progress, full history
- Import a training from text, export and restore a JSON backup
- Local-first: everything saves on the phone instantly and syncs to the cloud when online

## Install on iPhone
1. Open the live link in **Safari**.
2. Tap **Share**, then **Add to Home Screen**, then **Add**.
3. Open Gym Bro from the Home Screen and create your account.

## Development
```bash
npm install
npm run dev      # local dev server
npm run build    # production build in dist/
```
Pushing to `main` builds the app and publishes it to the `gh-pages` branch (GitHub Pages).

## Backend
The Supabase project URL and publishable key are in `src/config.ts`. They are public by design, because every row is protected by row-level security.
Run `supabase/setup.sql` once in the Supabase SQL editor to create the `gb_records` table and its policies.
