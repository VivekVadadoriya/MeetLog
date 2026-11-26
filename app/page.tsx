"use client";

import Link from "next/link";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "@/lib/db";
import { ContactRow } from "@/components/ContactRow";
import { SyncBadge } from "@/components/SyncBadge";

export default function Home() {
  const activeEvent = useLiveQuery(async () => {
    const id = (await db.settings.get("activeEventId"))?.value;
    return id ? (await db.events.get(id)) ?? null : null;
  });
  const drafts = useLiveQuery(() =>
    db.contacts.where("status").equals("draft").filter((c) => !c.deleted).count(),
  );
  const recent = useLiveQuery(() =>
    db.contacts.orderBy("createdAt").reverse().filter((c) => !c.deleted).limit(5).toArray(),
  );

  return (
    <div className="space-y-5">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">MeetLog</h1>
        <SyncBadge />
      </header>

      {activeEvent === undefined ? null : activeEvent ? (
        <Link href="/events" className="card block border-indigo-200 bg-indigo-50 p-4 dark:border-indigo-900 dark:bg-indigo-950/50">
          <div className="text-xs font-semibold uppercase tracking-wide text-indigo-600 dark:text-indigo-400">Active event</div>
          <div className="text-lg font-semibold">{activeEvent.name}</div>
          <div className="text-sm text-slate-500">
            {[activeEvent.eventDate, activeEvent.venue, activeEvent.city].filter(Boolean).join(" · ") || "New people get tagged with this event"}
          </div>
        </Link>
      ) : (
        <Link href="/events" className="card block border-dashed p-4 text-slate-500">
          No active event. <span className="font-semibold text-indigo-600">Create or pick one</span> so new people get tagged automatically.
        </Link>
      )}

      <Link href="/capture" className="btn-primary w-full py-5 text-lg">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
          <path d="M12 5v14M5 12h14" />
        </svg>
        Add person
      </Link>

      {!!drafts && (
        <Link href="/contacts?tab=draft" className="card flex items-center justify-between p-4">
          <div>
            <div className="font-semibold">Needs details</div>
            <div className="text-sm text-slate-500">Fill these in tonight while you still remember</div>
          </div>
          <span className="rounded-full bg-amber-500 px-3 py-1 text-sm font-bold text-white">{drafts}</span>
        </Link>
      )}

      {recent && recent.length > 0 && (
        <section>
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500">Recently added</h2>
          <div className="card divide-y divide-slate-100 overflow-hidden dark:divide-slate-800">
            {recent.map((c) => (
              <ContactRow key={c.id} c={c} />
            ))}
          </div>
        </section>
      )}

      {recent && recent.length === 0 && (
        <p className="pt-6 text-center text-slate-500">
          Nobody here yet. Tap <b>Add person</b> right after your next conversation.
        </p>
      )}
    </div>
  );
}
