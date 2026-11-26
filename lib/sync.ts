"use client";

import { db, type Contact, type MeetEvent, type Media } from "./db";
import { MEDIA_BUCKET, supabase } from "./supabase";
import { compressCard, compressImage } from "./image";

/**
 * Two-way sync between IndexedDB (phone) and Supabase.
 *
 * Push: rows with dirty=1, in FK order: events → companies → contacts → media.
 *       A row is marked clean only if it wasn't edited again while uploading.
 * Pull: rows whose server-set synced_at is newer than our cursor. A local row
 *       with unsynced edits is never overwritten (local wins; it gets pushed).
 */

export type SyncState = {
  status: "idle" | "syncing" | "error" | "offline" | "signed-out";
  lastSyncedAt?: number;
  error?: string;
};

let state: SyncState = { status: "idle" };
const listeners = new Set<() => void>();
function setState(s: Partial<SyncState>) {
  state = { ...state, ...s };
  listeners.forEach((l) => l());
}
export const syncStore = {
  subscribe(l: () => void) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
  get: () => state,
};

let inflight: Promise<void> | null = null;
let again = false;

/** Run a sync; concurrent calls coalesce into one follow-up run. */
export function syncNow(): Promise<void> {
  if (inflight) {
    again = true;
    return inflight;
  }
  inflight = (async () => {
    do {
      again = false;
      await runOnce();
    } while (again);
  })().finally(() => (inflight = null));
  return inflight;
}

async function runOnce() {
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    setState({ status: "offline" });
    return;
  }
  const { data } = await supabase.auth.getSession();
  const uid = data.session?.user.id;
  if (!uid) {
    setState({ status: "signed-out" });
    return;
  }
  setState({ status: "syncing", error: undefined });
  try {
    await pushEvents();
    await pushContacts();
    await pushMedia(uid);
    await pullEvents();
    await pullContacts();
    await pullMedia();
    setState({ status: "idle", lastSyncedAt: Date.now() });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String((e as { message?: string })?.message ?? e);
    setState({ status: navigator.onLine ? "error" : "offline", error: msg });
  }
}

// ── helpers ──────────────────────────────────────────────────────────────────
const iso = (ms: number) => new Date(ms).toISOString();
const ms = (s: string | null | undefined) => (s ? Date.parse(s) : Date.now());
const orNull = <T,>(v: T | undefined) => (v === undefined || v === "" ? null : v);
const orUndef = <T,>(v: T | null) => (v === null ? undefined : v);

function check<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data;
}

async function getCursor(table: string) {
  return (await db.settings.get(`pull:${table}`))?.value ?? "1970-01-01T00:00:00Z";
}
async function setCursor(table: string, value: string) {
  await db.settings.put({ key: `pull:${table}`, value });
}

const PAGE = 500;

// ── events ───────────────────────────────────────────────────────────────────
async function pushEvents() {
  const dirty = await db.events.where("dirty").equals(1).toArray();
  if (!dirty.length) return;
  check(
    await supabase.from("events").upsert(
      dirty.map((e) => ({
        id: e.id,
        name: e.name,
        event_date: orNull(e.eventDate),
        venue: orNull(e.venue),
        city: orNull(e.city),
        type: e.type,
        created_at: iso(e.createdAt),
        updated_at: iso(e.updatedAt),
        deleted_at: e.deleted ? iso(e.updatedAt) : null,
      })),
    ),
  );
  await markClean("events", dirty);
}

type EventRow = {
  id: string; name: string; event_date: string | null; venue: string | null; city: string | null;
  type: MeetEvent["type"] | null; created_at: string; updated_at: string; deleted_at: string | null; synced_at: string;
};

async function pullEvents() {
  for (;;) {
    const since = await getCursor("events");
    const rows = check(
      await supabase.from("events").select("*").gt("synced_at", since).order("synced_at").limit(PAGE),
    ) as EventRow[];
    if (!rows.length) return;
    await db.transaction("rw", db.events, async () => {
      for (const r of rows) {
        const local = await db.events.get(r.id);
        if (local?.dirty) continue;
        if (r.deleted_at) {
          await db.events.delete(r.id);
          continue;
        }
        await db.events.put({
          id: r.id,
          name: r.name,
          eventDate: orUndef(r.event_date),
          venue: orUndef(r.venue),
          city: orUndef(r.city),
          type: r.type ?? "other",
          createdAt: ms(r.created_at),
          updatedAt: ms(r.updated_at),
          dirty: 0,
        });
      }
    });
    await setCursor("events", rows[rows.length - 1].synced_at);
    if (rows.length < PAGE) return;
  }
}

// ── contacts (+ companies) ───────────────────────────────────────────────────
async function pushContacts() {
  const dirty = await db.contacts.where("dirty").equals(1).toArray();
  if (!dirty.length) return;

  const names = [...new Set(dirty.map((c) => c.company?.trim()).filter((n): n is string => !!n))];
  const companyId = new Map<string, string>();
  if (names.length) {
    const rows = check(
      await supabase
        .from("companies")
        .upsert(names.map((name) => ({ name })), { onConflict: "user_id,name" })
        .select("id,name"),
    ) as { id: string; name: string }[];
    rows.forEach((r) => companyId.set(r.name, r.id));
  }

  check(
    await supabase.from("contacts").upsert(
      dirty.map((c) => ({
        id: c.id,
        name: c.name,
        role: orNull(c.role),
        company_id: c.company?.trim() ? (companyId.get(c.company.trim()) ?? null) : null,
        city: orNull(c.city),
        phone: orNull(c.phone),
        email: orNull(c.email),
        linkedin: orNull(c.linkedin),
        x: orNull(c.x),
        instagram: orNull(c.instagram),
        website: orNull(c.website),
        expertise: orNull(c.expertise),
        how_we_met: orNull(c.howWeMet),
        they_need: orNull(c.theyNeed),
        i_can_offer: orNull(c.iCanOffer),
        promise: orNull(c.promise),
        notes: orNull(c.notes),
        tags: c.tags,
        warmth: c.warmth,
        status: c.status,
        met_event_id: orNull(c.metEventId),
        created_at: iso(c.createdAt),
        updated_at: iso(c.updatedAt),
        deleted_at: c.deleted ? iso(c.updatedAt) : null,
      })),
    ),
  );
  await markClean("contacts", dirty);
}

const CONTACT_COLS =
  "id,name,role,city,phone,email,linkedin,x,instagram,website,expertise,how_we_met,they_need,i_can_offer,promise,notes,tags,warmth,status,met_event_id,created_at,updated_at,deleted_at,synced_at,companies(name)";

type ContactRow = {
  id: string; name: string; role: string | null; city: string | null; phone: string | null; email: string | null;
  linkedin: string | null; x: string | null; instagram: string | null; website: string | null; expertise: string | null;
  how_we_met: string | null; they_need: string | null; i_can_offer: string | null; promise: string | null; notes: string | null;
  tags: string[] | null; warmth: Contact["warmth"]; status: Contact["status"]; met_event_id: string | null;
  created_at: string; updated_at: string; deleted_at: string | null; synced_at: string;
  companies: { name: string } | null;
};

async function pullContacts() {
  for (;;) {
    const since = await getCursor("contacts");
    const rows = check(
      await supabase.from("contacts").select(CONTACT_COLS).gt("synced_at", since).order("synced_at").limit(PAGE),
    ) as unknown as ContactRow[];
    if (!rows.length) return;
    await db.transaction("rw", db.contacts, async () => {
      for (const r of rows) {
        const local = await db.contacts.get(r.id);
        if (local?.dirty) continue;
        await db.contacts.put({
          id: r.id,
          name: r.name,
          role: orUndef(r.role),
          company: r.companies?.name,
          city: orUndef(r.city),
          phone: orUndef(r.phone),
          email: orUndef(r.email),
          linkedin: orUndef(r.linkedin),
          x: orUndef(r.x),
          instagram: orUndef(r.instagram),
          website: orUndef(r.website),
          expertise: orUndef(r.expertise),
          howWeMet: orUndef(r.how_we_met),
          theyNeed: orUndef(r.they_need),
          iCanOffer: orUndef(r.i_can_offer),
          promise: orUndef(r.promise),
          notes: orUndef(r.notes),
          tags: r.tags ?? [],
          warmth: r.warmth,
          status: r.status,
          metEventId: orUndef(r.met_event_id),
          createdAt: ms(r.created_at),
          updatedAt: ms(r.updated_at),
          dirty: 0,
          deleted: r.deleted_at ? 1 : 0,
        });
      }
    });
    await setCursor("contacts", rows[rows.length - 1].synced_at);
    if (rows.length < PAGE) return;
  }
}

// ── media ────────────────────────────────────────────────────────────────────
const EXT: Record<string, string> = {
  "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp",
  "audio/webm": "webm", "audio/mp4": "m4a", "audio/ogg": "ogg", "application/pdf": "pdf",
};

function extFor(m: Media) {
  const fromName = m.fileName?.match(/\.([a-z0-9]{1,8})$/i)?.[1]?.toLowerCase();
  return fromName ?? EXT[m.blob.type.split(";")[0]] ?? "bin";
}

async function pushMedia(uid: string) {
  const dirty = await db.media.where("dirty").equals(1).toArray();
  for (const m of dirty) {
    if (m.deleted) {
      // older rows may not know their storage path locally; ask the server
      const rows = check(
        await supabase.from("media").update({ deleted_at: new Date().toISOString() }).eq("id", m.id).select("storage_path"),
      ) as { storage_path: string }[];
      const path = m.storagePath ?? rows[0]?.storage_path;
      if (path) check(await supabase.storage.from(MEDIA_BUCKET).remove([path]));
      await db.media.delete(m.id);
      continue;
    }
    if (m.pending) {
      // still being shrunk on the capture screen: don't upload the full-size original
      if (Date.now() - m.createdAt < 60_000) continue;
      // app was closed mid-shrink: do it here
      const small = await (m.kind === "card" ? compressCard(m.blob) : compressImage(m.blob)).catch(() => m.blob);
      await db.media.update(m.id, { blob: small, pending: 0 });
      m.blob = small;
    }
    const type = m.blob.type || "application/octet-stream";
    const path = `${uid}/${m.contactId}/${m.id}.${extFor(m)}`;
    check(
      await supabase.storage.from(MEDIA_BUCKET).upload(path, m.blob, { upsert: true, contentType: type }),
    );
    check(
      await supabase.from("media").upsert({
        id: m.id,
        contact_id: m.contactId,
        kind: m.kind,
        storage_path: path,
        file_name: m.fileName ?? null,
        mime_type: type,
        size_bytes: m.blob.size,
        created_at: iso(m.createdAt),
      }),
    );
    await db.transaction("rw", db.media, async () => {
      const cur = await db.media.get(m.id);
      if (!cur) return;
      // deleted or replaced mid-upload → stay dirty so the next run handles it
      const changed = cur.deleted || cur.pending || cur.blob.size !== m.blob.size;
      await db.media.update(m.id, changed ? { storagePath: path } : { storagePath: path, dirty: 0 });
    });
  }
}

type MediaRow = {
  id: string; contact_id: string; kind: Media["kind"]; storage_path: string; file_name: string | null;
  created_at: string; deleted_at: string | null; synced_at: string;
};

/** Downloads files we don't have yet (e.g. a fresh install or a second device). */
async function pullMedia() {
  for (;;) {
    const since = await getCursor("media");
    const rows = check(
      await supabase.from("media").select("id,contact_id,kind,storage_path,file_name,created_at,deleted_at,synced_at")
        .gt("synced_at", since).order("synced_at").limit(100),
    ) as MediaRow[];
    if (!rows.length) return;
    for (const r of rows) {
      if (r.deleted_at) {
        await db.media.delete(r.id);
      } else if (!(await db.media.get(r.id))) {
        const blob = check(await supabase.storage.from(MEDIA_BUCKET).download(r.storage_path)) as Blob;
        await db.media.put({
          id: r.id, contactId: r.contact_id, kind: r.kind, blob, fileName: orUndef(r.file_name),
          storagePath: r.storage_path, createdAt: ms(r.created_at), dirty: 0,
        });
      }
      // advance per row so a failed download resumes here next time
      await setCursor("media", r.synced_at);
    }
    if (rows.length < 100) return;
  }
}

// ── shared ───────────────────────────────────────────────────────────────────
async function markClean(name: "events" | "contacts", pushed: { id: string; updatedAt: number }[]) {
  const table = db.table(name);
  await db.transaction("rw", table, async () => {
    for (const p of pushed) {
      const cur = await table.get(p.id);
      // edited again while we were uploading → stay dirty, next sync pushes it
      if (cur && cur.updatedAt === p.updatedAt) await table.update(p.id, { dirty: 0 });
    }
  });
}

/** Wipe everything on this phone (used on sign-out). */
export async function clearLocalData() {
  await db.transaction("rw", [db.contacts, db.events, db.media, db.settings], async () => {
    await Promise.all([db.contacts.clear(), db.events.clear(), db.media.clear(), db.settings.clear()]);
  });
}
