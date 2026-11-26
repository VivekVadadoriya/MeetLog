"use client";

import { Suspense, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import { contactMatches, db, type Warmth } from "@/lib/db";
import { ContactRow } from "@/components/ContactRow";

export default function ContactsPage() {
  return (
    <Suspense>
      <Contacts />
    </Suspense>
  );
}

function Contacts() {
  const params = useSearchParams();
  const router = useRouter();
  const tab = params.get("tab") === "draft" ? "draft" : "all";
  const eventFilter = params.get("event") ?? "";
  const [q, setQ] = useState("");
  const [tag, setTag] = useState("");
  const [warmth, setWarmth] = useState<Warmth | "">("");

  const contacts = useLiveQuery(() =>
    db.contacts.orderBy("createdAt").reverse().filter((c) => !c.deleted).toArray(),
  );
  const events = useLiveQuery(() => db.events.orderBy("createdAt").reverse().toArray());
  const eventName = useMemo(() => new Map(events?.map((e) => [e.id, e.name])), [events]);
  const allTags = useMemo(
    () => [...new Set(contacts?.flatMap((c) => c.tags) ?? [])].sort(),
    [contacts],
  );

  const shown = (contacts ?? []).filter(
    (c) =>
      (tab === "all" || c.status === "draft") &&
      (!eventFilter || c.metEventId === eventFilter) &&
      (!tag || c.tags.includes(tag)) &&
      (!warmth || c.warmth === warmth) &&
      contactMatches(c, q),
  );
  const draftCount = contacts?.filter((c) => c.status === "draft").length ?? 0;

  function setParam(key: string, value: string) {
    const p = new URLSearchParams(params.toString());
    if (value) p.set(key, value);
    else p.delete(key);
    router.replace(`/contacts${p.size ? `?${p}` : ""}`);
  }

  return (
    <div className="space-y-3">
      <h1 className="text-2xl font-bold">People</h1>

      <div className="grid grid-cols-2 rounded-xl bg-slate-200 p-1 text-sm font-semibold dark:bg-slate-800">
        {(["all", "draft"] as const).map((t) => (
          <button
            key={t}
            onClick={() => setParam("tab", t === "all" ? "" : t)}
            className={`rounded-lg py-2 ${tab === t ? "bg-white shadow dark:bg-slate-950" : "text-slate-500"}`}
          >
            {t === "all" ? "All" : `Needs details${draftCount ? ` (${draftCount})` : ""}`}
          </button>
        ))}
      </div>

      <input
        type="search"
        className="field"
        placeholder="Search name, company, topic, city…"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />

      <div className="flex gap-2 overflow-x-auto pb-1 text-sm">
        <select className="field w-auto py-2" value={eventFilter} onChange={(e) => setParam("event", e.target.value)}>
          <option value="">All events</option>
          {events?.map((e) => (
            <option key={e.id} value={e.id}>{e.name}</option>
          ))}
        </select>
        <select className="field w-auto py-2" value={warmth} onChange={(e) => setWarmth(e.target.value as Warmth | "")}>
          <option value="">Any warmth</option>
          <option value="cold">Cold</option>
          <option value="warm">Warm</option>
          <option value="close">Close</option>
        </select>
        {allTags.length > 0 && (
          <select className="field w-auto py-2" value={tag} onChange={(e) => setTag(e.target.value)}>
            <option value="">Any tag</option>
            {allTags.map((t) => (
              <option key={t} value={t}>#{t}</option>
            ))}
          </select>
        )}
      </div>

      {contacts && (
        <div className="text-xs text-slate-500">
          {shown.length} {shown.length === 1 ? "person" : "people"}
        </div>
      )}

      {shown.length > 0 && (
        <div className="card divide-y divide-slate-100 overflow-hidden dark:divide-slate-800">
          {shown.map((c) => (
            <ContactRow key={c.id} c={c} eventName={c.metEventId ? eventName.get(c.metEventId) : undefined} />
          ))}
        </div>
      )}
      {contacts && shown.length === 0 && (
        <p className="pt-8 text-center text-slate-500">
          {tab === "draft" ? "All caught up. Nobody needs details." : "No matches."}
        </p>
      )}
    </div>
  );
}
