# MeetLog: Product and Build Plan

> A phone-first web app that turns 30-second conversations at expos into searchable, photo-backed contact memories and follow-ups, built and hosted entirely on free tiers.

As of 2026-11-26

---

## 1. Problem and goals

**The problem.** You've started going to expos and meetups. You meet many people in a short time, and a week later you can't remember their name, what they do, what you talked about, or what you promised them. Each forgotten contact is a lost opportunity: a missed follow-up, an awkward "sorry, remind me your name?", or an introduction you could have made.

The real cause isn't a missing form. It's two moments:

1. **At the event**, you have ~30 seconds per person, one free hand, and bad wifi. If capture is slow, you skip it.
2. **Later**, you never look at your notes again before a follow-up or the next event.

**The product.** MeetLog is a private web app you install on your Android phone like an app. You capture a person in under 20 seconds (photo, card scan, voice note), and fill in details later. It remembers which event you met them at, what you talked about, and what you promised. Then it nudges you to follow up and helps you refresh names before the next event.

| Goal | Success metric |
|---|---|
| Capture everyone you meet | **Target:** add a contact at an event in < 30 s; ≥ 90% of real conversations logged |
| Rich enough to recall | **Target:** ≥ 80% of contacts have a photo **and** a note |
| Follow up on time | **Target:** follow-ups sent within 48 h of the event for ≥ 80% of promised items |
| Remember faces and names | **Target:** ≥ 70% correct on the face flashcard quiz before your next event |
| Cost nothing | ₹0/month hosting and services for at least the first 12 months |

**Non-goals**

| Won't do | Why |
|---|---|
| Scrape LinkedIn or other social profiles | Breaks LinkedIn's terms and can get your account restricted. You paste or scan links instead. |
| Multi-user / team CRM | It's your personal memory. Sharing adds auth, permissions and cost. |
| Native Android app (Play Store) | A web app you install from Chrome covers camera, voice, offline and share. Play Store costs a $25 fee and slows changes. |
| Record conversations | Recording people without consent is unethical and illegal in many places. You record your own voice summary afterwards. |
| Email or calendar sync | Useful but heavy. Revisit after V2 (section 13). |

---

## 2. Constraints

| Need | Tool | Cost |
|---|---|---|
| Frontend + installable app | Next.js as a PWA (installable web app) | Free |
| Hosting | Vercel Hobby plan (`meetlog.vercel.app`) | Free |
| Database + login + file storage | Supabase free plan (~500 MB DB, ~1 GB storage) | Free |
| Extra photo storage (only if needed) | Cloudflare R2 (~10 GB free) | Free |
| Business card OCR | Tesseract.js, runs in the browser | Free, unlimited |
| Voice to text | Chrome's built-in speech recognition (Web Speech API) on Android | Free, unlimited |
| AI note extraction (V2) | Google Gemini API free tier | Free within rate limits |
| Reminder emails | Resend (~3,000 emails/month free) | Free |
| Scheduled jobs (reminders, backup) | GitHub Actions cron | Free for this volume |
| Code + backups | Private GitHub repo | Free |

⚠ **Free-tier limits above are from memory, not checked today.** Confirm each one when you sign up; they change.

**Where "free" stops holding**

- **Supabase pauses free projects after ~7 days with no activity.** The daily reminder job (section 6) keeps it awake.
- **1 GB storage** fills at ~5,000 photos if you compress them to ~200 KB each. That's years of networking. If you outgrow it, move photos to Cloudflare R2.
- **A custom domain** (e.g. `meetlog.in`) costs ~₹800–1,000/year. Optional; the `vercel.app` address works fine.

---

## 3. Options and recommendation

| Option | How it works | Pros | Cons |
|---|---|---|---|
| Notion / Google Sheets template | A database with columns per field | Zero build; free | Slow on phone at events; no card scan, no offline, no nudges, no flashcards |
| Existing personal CRMs (Clay, Dex, Covve) | Ready-made apps | Polished | Best features are paid; your data lives in their system |
| Native Android app (Kotlin / Flutter) | Play Store app | Best device access | $25 fee, slower to build and update, still needs a backend |
| ✅ **Recommended:** Next.js PWA + Supabase | Installable web app, free backend | Free, works offline, camera + voice + share on Android, you own the data | You build and maintain it; free-tier limits |

**Why the PWA wins for you:** on Android Chrome, an installed web app gets almost everything a native app does: home screen icon, camera, voice recognition, offline storage, and appearing in the Android **Share** menu. You can change it in minutes and pay nothing.

---

## 4. Product principles

1. **Capture first, organise later.** At the event, only the name is required. Everything else can wait.
2. **One hand, three taps.** Any capture action at an event takes ≤ 3 taps from the home screen.
3. **Offline is normal.** Expo halls have bad network. Saving never waits for the internet.
4. **The photo is the memory.** Faces are remembered better than names, so photos are shown first everywhere.
5. **Every contact has a next step or is deliberately parked.** Contacts without a follow-up get marked "no action" so nothing silently rots.

---

## 5. Design and architecture

| Layer | Component | Job |
|---|---|---|
| UI | Next.js (App Router) + Tailwind | Screens, forms, search |
| Offline | Service worker + IndexedDB (via Dexie.js) | Cache app, queue saves while offline, sync when online |
| Device | Camera (`<input capture>`), Web Speech API, Web Share Target | Photos, voice notes, receive shared LinkedIn links |
| OCR | Tesseract.js in a Web Worker | Read business card text on the phone |
| Backend | Supabase Postgres + Row Level Security | Store data; only you can read your rows |
| Auth | Supabase Auth (Google login or email magic link) | Private access |
| Files | Supabase Storage (private bucket) | Photos, card images, voice audio |
| Jobs | GitHub Actions cron → Supabase + Resend | Daily nudges email, weekly backup |
| AI (V2) | Gemini API via a Next.js server route | Turn voice transcript into structured fields |

```
meetlog/
├── app/
│   ├── page.tsx                 # Home: today's follow-ups + big "+" button
│   ├── capture/page.tsx         # Quick capture screen (photo, name, voice)
│   ├── contacts/                # List, search, filters
│   │   └── [id]/page.tsx        # Contact profile + timeline
│   ├── events/                  # Events list and per-event contacts
│   ├── followups/page.tsx       # Due / overdue dashboard
│   ├── flashcards/page.tsx      # Face quiz (V2)
│   ├── share/page.tsx           # Receives links from Android Share menu
│   └── api/
│       └── extract/route.ts     # Voice note → fields via Gemini (V2)
├── lib/
│   ├── supabase.ts              # Supabase client
│   ├── offline-db.ts            # Dexie IndexedDB + sync queue
│   ├── ocr.ts                   # Tesseract card parsing
│   ├── image.ts                 # Compress photos to ~200 KB before upload
│   └── vcard.ts                 # Export contact to phone contacts
├── public/
│   ├── manifest.json            # PWA manifest + share_target
│   └── sw.js                    # Service worker
├── supabase/
│   └── migrations/001_init.sql  # Schema (section 8)
└── .github/workflows/
    ├── daily-nudges.yml         # Reminder email + keeps Supabase awake
    └── weekly-backup.yml        # Export DB + files list to backup repo
```

**Share target in `manifest.json`** (lets you share a LinkedIn profile straight into MeetLog from the LinkedIn app):

```json
{
  "name": "MeetLog",
  "short_name": "MeetLog",
  "start_url": "/",
  "display": "standalone",
  "share_target": {
    "action": "/share",
    "method": "GET",
    "params": { "title": "title", "text": "text", "url": "url" }
  }
}
```

---

## 6. How it works

```
ONCE (before an event)
  Create event ──> Set as "Active event" ──> (V2) Read pre-event briefing

PER PERSON (at the event, offline OK)
  Tap "+" ──┬─> Snap photo with them ─────────┐
            ├─> Scan business card ──> OCR ───┤
            ├─> Scan LinkedIn QR / share link ┼──> Save to phone (IndexedDB)
            └─> Hold mic: 20 s voice summary ─┘         │
                                                        v
                                         Auto-tag with active event
                                         Sync to Supabase when online

AFTER THE EVENT (same evening, ~10 min)
  "Needs details" inbox ──> Fill company, role, tags, promises
                        ──> One-tap follow-up (WhatsApp / email / LinkedIn)

DAILY (automatic, GitHub Actions 8:00 AM IST)
  Query due follow-ups + people not contacted in 90 days ──> Email digest
```

| Stage | Trigger | Output |
|---|---|---|
| Quick capture | You, at the event | Contact draft with name, photo/card/voice, event tag |
| Card OCR | Card photo | Name, email, phone, company pre-filled for you to confirm |
| Sync | Network returns | Draft saved to Supabase; photos uploaded compressed |
| Enrich | You, after the event | Complete profile + follow-up items |
| Nudge | Daily cron | Email listing due follow-ups and fading contacts |
| Recall | Before next event / when you meet them | Flashcards, search, briefing |

> **Key design choice: draft-first capture.** A contact can be saved with just a name (or just a photo). It lands in a "Needs details" inbox. This keeps capture under 20 seconds at the event and moves the typing to the evening, when you have time. Without this, you'll skip logging on a busy expo day and the whole app fails.

---

## 7. Android-specific features

Because you use Android, these browser features are available and free:

| Feature | How | Use in MeetLog |
|---|---|---|
| Install to home screen | Chrome "Add to Home screen" / install prompt | Opens full-screen like an app |
| Voice to text | Web Speech API (`webkitSpeechRecognition`) in Chrome | Hold-to-talk notes, transcribed live, no cost. Supports English and Hindi (`hi-IN`). |
| Share into the app | Web Share Target in `manifest.json` | From LinkedIn app: Share profile → MeetLog → pre-fills LinkedIn URL |
| Camera | `<input type="file" accept="image/*" capture="environment">` | Photos and card scans |
| QR scan | `BarcodeDetector` API in Chrome Android | Scan someone's LinkedIn QR code |
| Save to phone contacts | Download a `.vcf` file | Adds them to Android Contacts in one tap |
| WhatsApp follow-up | `https://wa.me/<number>?text=...` link | Opens WhatsApp with your message ready |

⚠ Web Speech API on Chrome sends audio to Google's servers for transcription and needs a network connection. When offline, MeetLog saves the raw audio and transcribes it later.

---

## 8. Data model

| Table | Key fields |
|---|---|
| `contacts` | name, photo, role, company_id, city, phone, email, linkedin, x, instagram, website, expertise, how_we_met, they_need, i_can_offer, warmth, status (draft/complete), met_event_id, introduced_by_id |
| `companies` | name, website, industry, size, description, notes |
| `events` | name, date, venue, city, type |
| `interactions` | contact_id, date, type (met/call/coffee/message/email), notes |
| `followups` | contact_id, description, due_date, done |
| `media` | contact_id, kind (photo/card/voice/doc), storage_path, transcript |
| `tags` + `contact_tags` | Free-form tags, e.g. `investor`, `ai`, `hiring`, `potential-client` |

```sql
create table events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users default auth.uid(),
  name text not null,
  event_date date,
  venue text,
  city text,
  type text check (type in ('expo','meetup','conference','other')),
  created_at timestamptz default now()
);

create table companies (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users default auth.uid(),
  name text not null,
  website text,
  industry text,
  size text,
  description text,
  notes text
);

create table contacts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users default auth.uid(),
  name text not null,
  role text,
  company_id uuid references companies,
  city text,
  phone text, email text,
  linkedin text, x text, instagram text, website text,
  expertise text,
  how_we_met text,
  they_need text,
  i_can_offer text,
  warmth text check (warmth in ('cold','warm','close')) default 'cold',
  status text check (status in ('draft','complete')) default 'draft',
  met_event_id uuid references events,
  introduced_by_id uuid references contacts,
  last_contacted_at timestamptz,
  created_at timestamptz default now()
);

create table interactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users default auth.uid(),
  contact_id uuid not null references contacts on delete cascade,
  happened_at timestamptz default now(),
  type text check (type in ('met','call','coffee','message','email')),
  notes text
);

create table followups (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users default auth.uid(),
  contact_id uuid not null references contacts on delete cascade,
  description text not null,          -- "Send pitch deck"
  due_date date,
  done boolean default false
);

create table media (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users default auth.uid(),
  contact_id uuid not null references contacts on delete cascade,
  kind text check (kind in ('photo','card','voice','doc')),
  storage_path text not null,
  transcript text
);

create table tags (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users default auth.uid(),
  name text not null,
  unique (user_id, name)
);

create table contact_tags (
  contact_id uuid references contacts on delete cascade,
  tag_id uuid references tags on delete cascade,
  primary key (contact_id, tag_id)
);

-- Full-text search across the fields you'll actually search
alter table contacts add column search tsvector generated always as (
  to_tsvector('simple', coalesce(name,'') || ' ' || coalesce(role,'') || ' ' ||
    coalesce(expertise,'') || ' ' || coalesce(how_we_met,'') || ' ' || coalesce(city,''))
) stored;
create index contacts_search_idx on contacts using gin (search);

-- Row Level Security: repeat for every table
alter table contacts enable row level security;
create policy "own rows" on contacts for all using (user_id = auth.uid());
```

**Follow-up message template**

```
Hi {first_name}, great meeting you at {event_name} yesterday.
I enjoyed our chat about {topic}. {promise_line}
Let's stay in touch!
```

---

## 9. Screens

| Screen | What's on it |
|---|---|
| **Home** | Active event banner, big "+" button, "Due today" follow-ups, "Needs details" count |
| **Quick capture** | Camera button, card scan, QR scan, name field, hold-to-talk mic, Save. Nothing else. |
| **Needs details inbox** | Drafts from recent events, photo-first, tap to complete |
| **Contact profile** | Photo, key facts, social links as buttons, how we met, they need / I offer, promises, timeline, media gallery, "Follow up" button |
| **Contacts list** | Photo grid or list, search bar, filters: event, tag, city, company, warmth |
| **Events** | Each event with the people you met there |
| **Follow-ups** | Overdue / today / this week, tick to mark done |
| **Flashcards (V2)** | Photo → guess name + where met → reveal |

---

## 10. Daily workflow

| Step | When | Your effort |
|---|---|---|
| Create event, set active | Morning of the event | ~1 min |
| Capture each person | Right after each conversation | ~20 s each |
| Fill drafts + add promises | Same evening | ~2 min per person |
| Send follow-ups | Within 48 h, from the Follow-ups screen | ~1 min each (template + one tap) |
| Read nudge email | Daily, automatic | ~1 min |
| Flashcard refresh | Night before the next event | ~5 min |

---

## 11. Rollout

| Phase | Scope | Time (target) | Exit criteria |
|---|---|---|---|
| **MVP** | Login, quick capture (photo, name, text note), active event, contact profile, companies, tags, search + filters, card OCR, offline save + sync, install on Android | ~2 weeks | Used at **1 real expo**; you logged ≥ 90% of people met |
| **V1** | Voice notes (Web Speech), LinkedIn share target + QR scan, follow-ups dashboard, interaction timeline, WhatsApp/email templates, `.vcf` export, CSV import/export (incl. LinkedIn connections CSV), daily nudge email, weekly backup | ~2 weeks | Follow-ups sent within 48 h for ≥ 80% of promises after 2 events |
| **V2** | Face flashcards, pre-event briefing, Gemini voice → structured fields, "they need / I offer" matching for intros, relationship health score, introduced-by network view | ~3 weeks | Flashcard score ≥ 70%; you made ≥ 1 intro using matching |

**Future expansion (after V2, only if you miss it):** Google Calendar link for meetings, birthday/job-change reminders, Hindi UI, shared view for a co-founder.

---

## 12. Risks and mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Capture feels slow, you stop using it | High | Draft-first capture, ≤ 3 taps, test speed at a real event before adding features |
| No network in the expo hall | High | Offline queue in IndexedDB; raw audio saved for later transcription |
| Supabase pauses after inactivity | Medium | Daily GitHub Actions job queries the DB |
| Free-tier limits change | Medium | Weekly backup to private GitHub repo; plain Postgres makes moving easy |
| Lost phone / data loss | Medium | Data lives in Supabase, not only on the phone; weekly backup |
| Privacy of other people's data | Medium | Private bucket, RLS on every table, Google login only; never make the app public |
| Photos fill storage | Low | Compress to ~200 KB on the phone; move to Cloudflare R2 if > 800 MB |
| Card OCR is inaccurate | Low | OCR only pre-fills; you confirm. Keep the card image attached. |
| Feature creep before MVP is used | High | No V1 work until MVP exit criteria in section 11 are met |

---

## 13. Recommendations

1. **Ask before the photo.** "Can we take a quick picture so I remember you?" Most people say yes, and it doubles as a memorable moment.
2. **Record the voice note within 2 minutes** of walking away. Say: name, company, what they do, what they need, what you promised. That order becomes your template.
3. **Always log a promise or mark "no action".** The follow-up list is what turns a contact into a relationship.
4. **Use 5–10 fixed tags at first** (`investor`, `founder`, `hiring`, `client-lead`, `mentor`, `tech`, `design`). Free-for-all tags become unsearchable.
5. **Do the evening review the same day.** After 24 hours, your memory of the conversation drops sharply.
6. **Import your LinkedIn connections CSV** (LinkedIn → Settings → Data privacy → Get a copy of your data) in V1, so the app isn't empty and search is useful from day one.
7. **Build the MVP before polishing the UI.** Plain Tailwind is fine. Speed of capture matters more than looks.

---

## 14. Open decisions

| # | Decision | Options | Recommendation |
|---|---|---|---|
| 1 | Login method | Google login / email magic link | **Google login.** One tap on Android, no email waiting. |
| 2 | App name | MeetLog / something else | **MeetLog** as a working name; rename anytime. |
| 3 | AI extraction in V2 | Gemini free tier / none | **Gemini free tier**, but only after you've used manual voice notes for ~2 events and know the fields you want. |
| 4 | Photo storage | Supabase Storage / Cloudflare R2 | **Supabase Storage** to start; R2 only if you pass ~800 MB. |
| 5 | Custom domain | `vercel.app` / own domain | **`vercel.app`** until the app proves useful. |

---

## 15. Next steps

1. **Create free accounts** you'll need: GitHub, Vercel (sign in with GitHub), Supabase. Resend can wait until V1.
2. **Tell me your next expo date**, so the MVP timeline targets it.
3. **Confirm open decisions** in section 14 (or accept the recommendations).
4. **I scaffold the MVP:** Next.js project, Supabase schema from section 8, quick capture screen, offline save, card OCR, and Vercel deploy.
5. **Install it on your Android phone** and log 3 test contacts (a friend works) before the real event.
