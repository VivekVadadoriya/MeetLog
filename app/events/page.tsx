"use client";

import Link from "next/link";
import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db, deleteEvent, listEvents, newId, setActiveEventId, type EventType, type MeetEvent } from "@/lib/db";

export default function Events() {
  const events = useLiveQuery(listEvents);
  const activeId = useLiveQuery(async () => (await db.settings.get("activeEventId"))?.value ?? "");
  const counts = useLiveQuery(async () => {
    const m = new Map<string, number>();
    await db.contacts.filter((c) => !c.deleted && !!c.metEventId).each((c) => {
      m.set(c.metEventId!, (m.get(c.metEventId!) ?? 0) + 1);
    });
    return m;
  });
  const [showForm, setShowForm] = useState(false);

  return (
    <div className="space-y-4">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Events</h1>
        {!showForm && (
          <button className="btn-primary px-3 py-2 text-sm" onClick={() => setShowForm(true)}>
            New event
          </button>
        )}
      </header>

      {(showForm || events?.length === 0) && <NewEventForm onDone={() => setShowForm(false)} />}

      <div className="space-y-3">
        {events?.map((e) => {
          const active = e.id === activeId;
          return (
            <div key={e.id} className={`card p-4 ${active ? "border-indigo-400 ring-2 ring-indigo-500/20" : ""}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-semibold">{e.name}</div>
                  <div className="text-sm text-slate-500">
                    {[e.eventDate, e.venue, e.city, e.type].filter(Boolean).join(" · ")}
                  </div>
                </div>
                {active ? (
                  <button className="shrink-0 text-sm text-slate-500" onClick={() => setActiveEventId(undefined)}>
                    End
                  </button>
                ) : (
                  <button className="shrink-0 text-sm font-semibold text-indigo-600" onClick={() => setActiveEventId(e.id)}>
                    Set active
                  </button>
                )}
              </div>
              <div className="mt-2 flex items-center justify-between text-sm">
                {active ? <span className="font-semibold text-indigo-600">● Active now</span> : <span />}
                <div className="flex items-center gap-4">
                  <button className="text-slate-400" onClick={() => confirmDelete(e, counts?.get(e.id) ?? 0)}>
                    Delete
                  </button>
                  <Link href={`/contacts?event=${e.id}`} className="text-indigo-600">
                    {counts?.get(e.id) ?? 0} people ›
                  </Link>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

async function confirmDelete(e: MeetEvent, people: number) {
  const msg =
    people > 0
      ? `Delete "${e.name}"?\n\nThe ${people} ${people === 1 ? "person" : "people"} you met there stay in your contacts; only the event tag is removed.`
      : `Delete "${e.name}"?`;
  if (confirm(msg)) await deleteEvent(e.id);
}

function NewEventForm({ onDone }: { onDone: () => void }) {
  const [name, setName] = useState("");
  const [eventDate, setEventDate] = useState(() => new Date().toLocaleDateString("en-CA"));
  const [venue, setVenue] = useState("");
  const [city, setCity] = useState("");
  const [type, setType] = useState<EventType>("expo");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    const id = newId();
    const now = Date.now();
    await db.events.add({
      id,
      name: name.trim(),
      eventDate: eventDate || undefined,
      venue: venue.trim() || undefined,
      city: city.trim() || undefined,
      type,
      createdAt: now,
      updatedAt: now,
      dirty: 1,
    });
    await setActiveEventId(id);
    onDone();
  }

  return (
    <form onSubmit={submit} className="card space-y-3 p-4">
      <input className="field" placeholder="Event name, e.g. TechSparks 2026" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
      <div className="grid grid-cols-2 gap-2">
        <input className="field" type="date" value={eventDate} onChange={(e) => setEventDate(e.target.value)} />
        <select className="field" value={type} onChange={(e) => setType(e.target.value as EventType)}>
          <option value="expo">Expo</option>
          <option value="meetup">Meetup</option>
          <option value="conference">Conference</option>
          <option value="other">Other</option>
        </select>
        <input className="field" placeholder="Venue" value={venue} onChange={(e) => setVenue(e.target.value)} />
        <input className="field" placeholder="City" value={city} onChange={(e) => setCity(e.target.value)} />
      </div>
      <div className="flex gap-2">
        <button className="btn-primary flex-1" disabled={!name.trim()}>Create & set active</button>
        <button type="button" className="btn-ghost" onClick={onDone}>Cancel</button>
      </div>
    </form>
  );
}
