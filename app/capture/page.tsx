"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { createContact, getActiveEvent, newId, replaceMediaBlob, type NewMedia } from "@/lib/db";
import { compressCard, compressImage } from "@/lib/image";
import { BlobImg } from "@/components/Avatar";
import { VoiceButton } from "@/components/VoiceButton";

/**
 * Quick capture: photo, card, name, one note (typed or spoken), Save.
 * Any one of name / photo / card / voice clip is enough. Saves to the phone
 * instantly; works offline.
 *
 * Images are shrunk in the background. Save never waits for that: it stores the
 * full-size original at once and swaps in the shrunk copy when it's ready.
 */
type PendingImage = { raw: Blob; small?: Blob; task: Promise<Blob> };

function shrinkInBackground(file: Blob, kind: "photo" | "card"): PendingImage {
  const p: PendingImage = { raw: file, task: Promise.resolve(file) };
  p.task = (kind === "card" ? compressCard(file) : compressImage(file))
    .catch(() => file)
    .then((b) => (p.small = b));
  return p;
}

export default function Capture() {
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const [photo, setPhoto] = useState<PendingImage>();
  const [card, setCard] = useState<PendingImage>();
  const [clips, setClips] = useState<Blob[]>([]);
  const [busy, setBusy] = useState(false);
  const [savedCount, setSavedCount] = useState(0);
  const [toast, setToast] = useState<string>();
  const photoRef = useRef<HTMLInputElement>(null);
  const cardRef = useRef<HTMLInputElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);

  const activeEvent = useLiveQuery(getActiveEvent);

  async function onImage(e: React.ChangeEvent<HTMLInputElement>, kind: "photo" | "card") {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const p = shrinkInBackground(file, kind);
    if (kind === "card") setCard(p);
    else setPhoto(p);
    if (!name) nameRef.current?.focus();
  }

  async function save() {
    if (!canSave) return;
    setBusy(true);
    const when = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    const finalName = name.trim() || `Unnamed (${when})`;
    const images = [
      ...(photo ? [{ kind: "photo" as const, p: photo }] : []),
      ...(card ? [{ kind: "card" as const, p: card }] : []),
    ].map((x) => ({ ...x, id: newId() }));
    const media: NewMedia[] = [
      ...images.map(({ kind, p, id }) => ({ id, kind, blob: p.small ?? p.raw, pending: p.small ? (0 as const) : (1 as const) })),
      ...clips.map((blob) => ({ kind: "voice" as const, blob })),
    ];
    await createContact({ name: finalName, notes: note.trim() || undefined, metEventId: activeEvent?.id }, media);
    for (const { p, id } of images) {
      if (!p.small) p.task.then((small) => replaceMediaBlob(id, small));
    }
    setName("");
    setNote("");
    setPhoto(undefined);
    setCard(undefined);
    setClips([]);
    setBusy(false);
    setSavedCount((n) => n + 1);
    setToast(`Saved ${finalName}`);
    setTimeout(() => setToast(undefined), 2000);
  }

  const canSave = !!name.trim() || !!photo || !!card || clips.length > 0;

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

      <input ref={photoRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => onImage(e, "photo")} />
      <input ref={cardRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => onImage(e, "card")} />

      <div className="grid grid-cols-[2fr_1fr] gap-3">
        <button
          type="button"
          onClick={() => photoRef.current?.click()}
          className="card flex aspect-[4/3] items-center justify-center overflow-hidden text-slate-500"
        >
          {photo ? (
            <BlobImg blob={photo.small ?? photo.raw} alt="Photo" className="h-full w-full object-cover" />
          ) : (
            <div className="flex flex-col items-center gap-1 px-2 text-center">
              <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 7h3l2-3h6l2 3h3a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1z" />
                <circle cx="12" cy="13" r="4" />
              </svg>
              <span className="text-sm font-medium">Photo</span>
              <span className="text-[11px] leading-tight">“Quick picture so I remember you?”</span>
            </div>
          )}
        </button>
        <button
          type="button"
          onClick={() => cardRef.current?.click()}
          className="card flex aspect-[3/4] items-center justify-center overflow-hidden text-slate-500 sm:aspect-auto"
        >
          {card ? (
            <BlobImg blob={card.small ?? card.raw} alt="Business card" className="h-full w-full object-cover" />
          ) : (
            <div className="flex flex-col items-center gap-1 px-2 text-center">
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                <rect x="2" y="5" width="20" height="14" rx="2" />
                <circle cx="8" cy="11" r="2" />
                <path d="M5 16c.5-1.5 1.6-2 3-2s2.5.5 3 2M14 10h5M14 14h3" />
              </svg>
              <span className="text-sm font-medium">Card</span>
            </div>
          )}
        </button>
      </div>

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
        <div className="mt-2">
          <VoiceButton
            label="Speak note"
            onText={(t) => setNote((n) => (n.trim() ? `${n.trim()} ${t}` : t))}
            onAudio={(b) => setClips((c) => [...c, b])}
          />
        </div>
        {clips.length > 0 && (
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            🎙 {clips.length} voice clip{clips.length > 1 ? "s" : ""} will be attached
            <button className="ml-2 text-red-600" onClick={() => setClips([])}>remove</button>
          </p>
        )}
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
