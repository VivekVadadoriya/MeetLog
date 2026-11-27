# MeetLog

> **Moved.** This project now lives in the PersonalOS repo at `apps/meetlog/`, and development continues there. This repository is archived and kept only for its history.


Phone-first PWA for remembering people you meet at expos and meetups. Plan: [networking-memory-app-plan.md](networking-memory-app-plan.md).

**Architecture:** IndexedDB (Dexie) on the phone is the source of truth, so saving never waits for the network. `lib/sync.ts` pushes and pulls changes to Supabase (Postgres + RLS, private `media` bucket). Every page is a static client page; `public/sw.js` caches them so the app opens offline. The service worker only registers in production builds.

## Setup

1. Create a Supabase project. Run `supabase/migrations/*.sql` in order in the SQL Editor.
2. Create `.env.local`:
   ```
   NEXT_PUBLIC_SUPABASE_URL=https://<project>.supabase.co
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
   ```
3. In Supabase Auth → URL Configuration, add your origins (`http://localhost:3000/**`, `https://<app>.vercel.app/**`).
4. Run `npm install`, then `npm run dev`.

To test offline/PWA behaviour, run `npm run build && npm start` (the service worker is disabled in dev).

## Deploy

Import the GitHub repo in Vercel and set the two `NEXT_PUBLIC_SUPABASE_*` env vars.
