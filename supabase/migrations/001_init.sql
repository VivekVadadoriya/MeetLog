-- MeetLog schema (plan §8), adapted for offline-first sync.
-- Run once in Supabase Dashboard → SQL Editor → New query → paste → Run.
--
-- Sync notes:
--  * Row ids are generated on the phone (uuid) and upserted, so offline saves never collide.
--  * synced_at is set by the server on every write; devices pull "rows changed since X" by it.
--  * Deletes are soft (deleted_at) so they reach other devices.
--  * Tags are a text[] on contacts instead of tags + contact_tags tables: single user,
--    far simpler sync, still indexed (GIN).

create extension if not exists pgcrypto;

-- ── helpers ────────────────────────────────────────────────────────────────
create or replace function public.touch_synced_at()
returns trigger language plpgsql as $$
begin
  new.synced_at := now();
  return new;
end $$;

-- ── events ─────────────────────────────────────────────────────────────────
create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  name text not null,
  event_date date,
  venue text,
  city text,
  type text check (type in ('expo','meetup','conference','other')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  synced_at timestamptz not null default now()
);

-- ── companies ──────────────────────────────────────────────────────────────
create table if not exists public.companies (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  name text not null,
  website text,
  industry text,
  size text,
  description text,
  notes text,
  created_at timestamptz not null default now(),
  unique (user_id, name)
);

-- ── contacts ───────────────────────────────────────────────────────────────
create table if not exists public.contacts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  name text not null,
  role text,
  company_id uuid references public.companies on delete set null,
  city text,
  phone text,
  email text,
  linkedin text, x text, instagram text, website text,
  expertise text,
  how_we_met text,
  they_need text,
  i_can_offer text,
  promise text,
  notes text,
  tags text[] not null default '{}',
  warmth text not null default 'cold' check (warmth in ('cold','warm','close')),
  status text not null default 'draft' check (status in ('draft','complete')),
  met_event_id uuid references public.events on delete set null,
  introduced_by_id uuid references public.contacts on delete set null,
  last_contacted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  synced_at timestamptz not null default now()
);

alter table public.contacts add column if not exists search tsvector generated always as (
  to_tsvector('simple',
    coalesce(name,'') || ' ' || coalesce(role,'') || ' ' || coalesce(city,'') || ' ' ||
    coalesce(expertise,'') || ' ' || coalesce(how_we_met,'') || ' ' ||
    coalesce(they_need,'') || ' ' || coalesce(i_can_offer,'') || ' ' || coalesce(notes,''))
) stored;

create index if not exists contacts_search_idx on public.contacts using gin (search);
create index if not exists contacts_tags_idx on public.contacts using gin (tags);
create index if not exists contacts_sync_idx on public.contacts (user_id, synced_at);
create index if not exists contacts_event_idx on public.contacts (met_event_id);

-- ── interactions / followups (used from V1) ────────────────────────────────
create table if not exists public.interactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  contact_id uuid not null references public.contacts on delete cascade,
  happened_at timestamptz not null default now(),
  type text check (type in ('met','call','coffee','message','email')),
  notes text
);

create table if not exists public.followups (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  contact_id uuid not null references public.contacts on delete cascade,
  description text not null,
  due_date date,
  done boolean not null default false
);

-- ── media (files live in the private "media" storage bucket) ───────────────
create table if not exists public.media (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  contact_id uuid not null references public.contacts on delete cascade,
  kind text not null check (kind in ('photo','card','voice','doc')),
  storage_path text not null,
  transcript text,
  created_at timestamptz not null default now(),
  deleted_at timestamptz,
  synced_at timestamptz not null default now()
);
create index if not exists media_contact_idx on public.media (contact_id);
create index if not exists media_sync_idx on public.media (user_id, synced_at);

-- ── synced_at triggers ─────────────────────────────────────────────────────
drop trigger if exists events_touch on public.events;
create trigger events_touch before insert or update on public.events
  for each row execute function public.touch_synced_at();
drop trigger if exists contacts_touch on public.contacts;
create trigger contacts_touch before insert or update on public.contacts
  for each row execute function public.touch_synced_at();
drop trigger if exists media_touch on public.media;
create trigger media_touch before insert or update on public.media
  for each row execute function public.touch_synced_at();

-- ── Row Level Security: only you can see or change your rows ───────────────
do $$
declare t text;
begin
  foreach t in array array['events','companies','contacts','interactions','followups','media'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "own rows" on public.%I', t);
    execute format(
      'create policy "own rows" on public.%I for all to authenticated
         using (user_id = (select auth.uid()))
         with check (user_id = (select auth.uid()))', t);
  end loop;
end $$;

-- ── Storage: private bucket, files under <user_id>/... ─────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', false, 10485760, array['image/jpeg','image/png','image/webp','audio/webm','audio/mp4','audio/ogg','application/pdf'])
on conflict (id) do nothing;

drop policy if exists "media own files" on storage.objects;
create policy "media own files" on storage.objects for all to authenticated
  using (bucket_id = 'media' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'media' and (storage.foldername(name))[1] = (select auth.uid())::text);
