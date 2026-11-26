"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { createContact, db } from "@/lib/db";
import { compressImage } from "@/lib/image";
import { BlobImg } from "@/components/Avatar";

/**
 * Quick capture: photo, name, one note, Save. Nothing else (plan §9).
 * Only one of name/photo is required. Saves to the phone instantly; works offline.
 */
export default function Capture() {
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const [photo, setPhoto] = useState<Blob>();
  const [busy, setBusy] = useState(false);
  const [savedCount, setSavedCount] = useState(0);
  const [toast, setToast] = useState<string>();
  const fileRef = useRef<HTMLInputElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);

  const activeEvent = useLiveQuery(async () => {
    const id = (await db.settings.get("activeEventId"))?.value;
    return id ? (await db.events.get(id)) ?? null : null;
  });

  async function onPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBusy(true);
    try {
      setPhoto(await compressImage(file));
    } catch {
      setPhoto(file);
    } finally {
      setBusy(false);
      nameRef.current?.focus();
    }
  }

  async function save() {
    if (!name.trim() && !photo) return;
    setBusy(true);
    const when = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    const finalName = name.trim() || `Unnamed (${when})`;
    await createContact(
      {
        name: finalName,
        notes: note.trim() || undefined,
        metEventId: activeEvent?.id,
      },
      photo,
    );
    setName("");
    setNote("");
    setPhoto(undefined);
    setBusy(false);
    setSavedCount((n) => n + 1);
    setToast(`Saved ${finalName}`);
    setTimeout(() => setToast(undefined), 2000);
  }

  const canSave = !!name.trim() || !!photo;

  return (
    <div className="flex min-h-[calc(100dvh-2rem)] flex-col gap-4">
      <header className="flex items-center justify-between">
        <Link href="/" className="text-indigo-600">
          {savedCount ? "Done" : "Cancel"}
        </Link>
        <div className="text-center">
          <div className="font-semibold">Add person</div>
          <div className="text-xs text-slate-500">{activeEvent ? `at ${activeEvent.name}` : "no active event"}</div>
        </div>
        <span className="w-12 text-right text-sm text-slate-400">{savedCount ? `+${savedCount}` : ""}</span>
      </header>

      <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={onPhoto} />
      <button
        type="button"
        onClick={() => fileRef.current?.click()}
        className="card flex aspect-[4/3] w-full items-center justify-center overflow-hidden text-slate-500"
      >
        {photo ? (
          <BlobImg blob={photo} alt="Photo" className="h-full w-full object-cover" />
        ) : (
          <div className="flex flex-col items-center gap-2">
            <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
              <path d="M4 7h3l2-3h6l2 3h3a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1z" />
              <circle cx="12" cy="13" r="4" />
            </svg>
            <span className="font-medium">{busy ? "Processing…" : "Tap to take a photo"}</span>
            <span className="text-xs">“Can we take a quick picture so I remember you?”</span>
          </div>
        )}
      </button>

      <div>
        <label className="label" htmlFor="name">Name</label>
        <input
          ref={nameRef}
          id="name"
          className="field"
          value={name}
          onChange={(e) => setName(e.target.value)}
          autoComplete="off"
          autoCapitalize="words"
          enterKeyHint="done"
          placeholder="e.g. Priya Sharma"
        />
      </div>

      <div>
        <label className="label" htmlFor="note">Quick note</label>
        <textarea
          id="note"
          className="field min-h-24"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Company, what they do, what you promised…"
        />
      </div>

      <div className="mt-auto pb-[env(safe-area-inset-bottom)]">
        <button className="btn-primary w-full py-4 text-lg" disabled={!canSave || busy} onClick={save}>
          Save
        </button>
      </div>

      {toast && (
        <div className="fixed inset-x-0 top-4 z-30 mx-auto w-fit rounded-full bg-emerald-600 px-4 py-2 text-sm font-semibold text-white shadow-lg">
          ✓ {toast}
        </div>
      )}
    </div>
  );
}
