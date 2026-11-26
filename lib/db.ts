import Dexie, { type EntityTable } from "dexie";

/**
 * Local-first store. IndexedDB on the phone is the source of truth so that
 * saving never waits for the network. `dirty` marks rows that still need to
 * be pushed to Supabase (Step 2: sync).
 */

export type Warmth = "cold" | "warm" | "close";
export type ContactStatus = "draft" | "complete";
export type EventType = "expo" | "meetup" | "conference" | "other";

export interface Contact {
  id: string;
  name: string;
  role?: string;
  company?: string;
  city?: string;
  phone?: string;
  email?: string;
  linkedin?: string;
  x?: string;
  instagram?: string;
  website?: string;
  expertise?: string;
  howWeMet?: string;
  theyNeed?: string;
  iCanOffer?: string;
  promise?: string; // what I promised them; becomes a follow-up in V1
  notes?: string;
  tags: string[];
  warmth: Warmth;
  status: ContactStatus;
  metEventId?: string;
  createdAt: number;
  updatedAt: number;
  dirty: 0 | 1;
  deleted?: 0 | 1;
}

export interface MeetEvent {
  id: string;
  name: string;
  eventDate?: string; // yyyy-mm-dd
  venue?: string;
  city?: string;
  type: EventType;
  createdAt: number;
  updatedAt: number;
  dirty: 0 | 1;
  deleted?: 0 | 1;
}

export type MediaKind = "photo" | "card" | "voice" | "doc";

export interface Media {
  id: string;
  contactId: string;
  kind: MediaKind;
  blob: Blob;
  /** Original file name, for attachments. */
  fileName?: string;
  /** Set once uploaded; needed to remove the file from storage on delete. */
  storagePath?: string;
  createdAt: number;
  dirty: 0 | 1;
  deleted?: 0 | 1;
  /** Full-size camera image saved instantly; a shrunk version replaces it shortly. */
  pending?: 0 | 1;
}

export interface NewMedia {
  id?: string;
  kind: MediaKind;
  blob: Blob;
  fileName?: string;
  pending?: 0 | 1;
}

export interface Setting {
  key: string;
  value: string;
}

export const db = new Dexie("meetlog") as Dexie & {
  contacts: EntityTable<Contact, "id">;
  events: EntityTable<MeetEvent, "id">;
  media: EntityTable<Media, "id">;
  settings: EntityTable<Setting, "key">;
};

db.version(1).stores({
  contacts: "id, name, status, metEventId, createdAt, updatedAt, dirty, *tags",
  events: "id, eventDate, createdAt, dirty",
  media: "id, contactId, kind, dirty",
  settings: "key",
});

export const newId = () => crypto.randomUUID();

/** The fixed starter tag set (plan §13.4): free-for-all tags become unsearchable. */
export const SUGGESTED_TAGS = [
  "investor",
  "founder",
  "hiring",
  "client-lead",
  "mentor",
  "tech",
  "design",
];

export async function getActiveEventId(): Promise<string | undefined> {
  return (await db.settings.get("activeEventId"))?.value || undefined;
}

export async function setActiveEventId(id: string | undefined) {
  if (id) await db.settings.put({ key: "activeEventId", value: id });
  else await db.settings.delete("activeEventId");
}

export async function createContact(
  input: Partial<Contact> & { name: string },
  media: NewMedia[] = [],
): Promise<string> {
  const now = Date.now();
  const id = newId();
  await db.transaction("rw", db.contacts, db.media, async () => {
    await db.contacts.add({
      tags: [],
      warmth: "cold",
      status: "draft",
      ...input,
      id,
      createdAt: now,
      updatedAt: now,
      dirty: 1,
    });
    for (const m of media) {
      await db.media.add({ ...m, id: m.id ?? newId(), contactId: id, createdAt: now, dirty: 1 });
    }
  });
  return id;
}

export async function updateContact(id: string, changes: Partial<Contact>) {
  await db.contacts.update(id, { ...changes, updatedAt: Date.now(), dirty: 1 });
}

export async function addMedia(contactId: string, m: NewMedia) {
  await db.media.add({ ...m, id: newId(), contactId, createdAt: Date.now(), dirty: 1 });
}

/** Swap in the shrunk image once it's ready; it then uploads instead of the original. */
export async function replaceMediaBlob(id: string, blob: Blob) {
  await db.media.update(id, { blob, pending: 0, dirty: 1 });
}

/** Never uploaded → just drop it. Uploaded → soft delete so sync removes it from the cloud. */
export async function deleteMedia(id: string) {
  const m = await db.media.get(id);
  if (!m) return;
  if (m.dirty && !m.storagePath) await db.media.delete(id);
  else await db.media.update(id, { deleted: 1, dirty: 1 });
}

/** Non-deleted events, newest first. */
export function listEvents() {
  return db.events.orderBy("createdAt").reverse().filter((e) => !e.deleted).toArray();
}

export async function getActiveEvent() {
  const id = await getActiveEventId();
  const e = id ? await db.events.get(id) : undefined;
  return e && !e.deleted ? e : null;
}

/**
 * Delete an event. People met there are kept; they just lose the event tag.
 */
export async function deleteEvent(id: string) {
  const now = Date.now();
  await db.transaction("rw", db.events, db.contacts, db.settings, async () => {
    await db.events.update(id, { deleted: 1, dirty: 1, updatedAt: now });
    await db.contacts
      .where("metEventId")
      .equals(id)
      .modify((c) => {
        delete c.metEventId;
        c.updatedAt = now;
        c.dirty = 1;
      });
    if ((await getActiveEventId()) === id) await setActiveEventId(undefined);
  });
}

/** Soft delete so the deletion can sync later. */
export async function deleteContact(id: string) {
  await updateContact(id, { deleted: 1 });
}

export function contactMatches(c: Contact, q: string): boolean {
  if (!q) return true;
  const hay = [
    c.name,
    c.role,
    c.company,
    c.city,
    c.expertise,
    c.howWeMet,
    c.theyNeed,
    c.iCanOffer,
    c.notes,
    c.email,
    c.tags.join(" "),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return q
    .toLowerCase()
    .split(/\s+/)
    .every((term) => hay.includes(term));
}
