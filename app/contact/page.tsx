"use client";

import Link from "next/link";
import { Suspense, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import {
  addMedia,
  db,
  deleteContact,
  deleteMedia,
  listEvents,
  SUGGESTED_TAGS,
  updateContact,
  type Contact,
  type Media,
  type Warmth,
} from "@/lib/db";
import { compressCard, compressImage } from "@/lib/image";
import { Avatar, BlobAudio, BlobImg } from "@/components/Avatar";
import { VoiceButton } from "@/components/VoiceButton";

export default function ContactPage() {
  return (
    <Suspense>
      <ContactLoader />
    </Suspense>
  );
}

function ContactLoader() {
  const id = useSearchParams().get("id") ?? "";
  const contact = useLiveQuery(() => db.contacts.get(id).then((c) => c ?? null), [id]);
  if (contact === undefined) return null;
  if (!contact || contact.deleted)
    return (
      <p className="pt-10 text-center text-slate-500">
        Contact not found. <Link href="/contacts" className="text-indigo-600">Back to people</Link>
      </p>
    );
  // key: reset local form state when switching contacts
  return <ContactProfile key={contact.id} c={contact} />;
}

type TextField = keyof Pick<
  Contact,
  | "name" | "role" | "company" | "city" | "phone" | "email" | "linkedin" | "x" | "instagram"
  | "website" | "expertise" | "howWeMet" | "theyNeed" | "iCanOffer" | "promise" | "notes"
>;

function ContactProfile({ c }: { c: Contact }) {
  const router = useRouter();
  const events = useLiveQuery(listEvents);
  const media = useLiveQuery(
    () => db.media.where({ contactId: c.id }).filter((m) => !m.deleted).sortBy("createdAt"),
    [c.id],
  );
  const fileRef = useRef<HTMLInputElement>(null);
  const [newTag, setNewTag] = useState("");

  const metEvent = events?.find((e) => e.id === c.metEventId);
  const save = (changes: Partial<Contact>) => updateContact(c.id, changes);

  async function onPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    await addMedia(c.id, { kind: "photo", blob: await compressImage(file).catch(() => file) });
  }

  function toggleTag(t: string) {
    const tag = t.trim().toLowerCase().replace(/^#/, "").replace(/\s+/g, "-");
    if (!tag) return;
    save({ tags: c.tags.includes(tag) ? c.tags.filter((x) => x !== tag) : [...c.tags, tag] });
  }

  const phoneDigits = c.phone?.replace(/[^\d+]/g, "").replace(/^\+/, "");

  return (
    <div className="space-y-5">
      <header className="flex items-center justify-between">
        <button onClick={() => router.back()} className="text-indigo-600">‹ Back</button>
        {c.status === "draft" ? (
          <button className="btn-primary px-3 py-2 text-sm" onClick={() => save({ status: "complete" })}>
            Mark details done
          </button>
        ) : (
          <span className="text-sm text-emerald-600">✓ Complete</span>
        )}
      </header>

      <div className="flex items-center gap-4">
        <button onClick={() => fileRef.current?.click()} aria-label="Add photo">
          <Avatar contactId={c.id} name={c.name} size={88} />
        </button>
        <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={onPhoto} />
        <div className="min-w-0 flex-1">
          <Input field="name" c={c} className="field text-xl font-bold" placeholder="Name" />
          {metEvent && <div className="mt-1 text-sm text-slate-500">Met at {metEvent.name}</div>}
        </div>
      </div>

      {/* One-tap actions */}
      <div className="flex flex-wrap gap-2">
        {c.phone && <Action href={`tel:${c.phone}`}>Call</Action>}
        {phoneDigits && <Action href={`https://wa.me/${phoneDigits}`}>WhatsApp</Action>}
        {c.email && <Action href={`mailto:${c.email}`}>Email</Action>}
        {c.linkedin && <Action href={normalizeUrl(c.linkedin, "linkedin.com/in/")}>LinkedIn</Action>}
        {c.x && <Action href={normalizeUrl(c.x, "x.com/")}>X</Action>}
        {c.instagram && <Action href={normalizeUrl(c.instagram, "instagram.com/")}>Instagram</Action>}
        {c.website && <Action href={normalizeUrl(c.website, "")}>Website</Action>}
      </div>

      <Section title="Who">
        <Row label="Role"><Input field="role" c={c} placeholder="Founder, PM, Sales head…" /></Row>
        <Row label="Company"><Input field="company" c={c} /></Row>
        <Row label="City"><Input field="city" c={c} /></Row>
        <Row label="Expertise"><Input field="expertise" c={c} placeholder="What they're good at" /></Row>
      </Section>

      <Section title="Memory">
        <Row label="Event">
          <select className="field" value={c.metEventId ?? ""} onChange={(e) => save({ metEventId: e.target.value || undefined })}>
            <option value="">—</option>
            {events?.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
          </select>
        </Row>
        <Row label="How we met / what we talked about"><Input field="howWeMet" c={c} multiline voice /></Row>
        <Row label="They need"><Input field="theyNeed" c={c} multiline /></Row>
        <Row label="I can offer"><Input field="iCanOffer" c={c} multiline /></Row>
        <Row label="I promised"><Input field="promise" c={c} multiline placeholder="Send deck, intro to X… (or leave blank = no action)" /></Row>
        <Row label="Notes"><Input field="notes" c={c} multiline voice /></Row>
        <div>
          <span className="label">Warmth</span>
          <div className="grid grid-cols-3 gap-2">
            {(["cold", "warm", "close"] as Warmth[]).map((w) => (
              <button
                key={w}
                onClick={() => save({ warmth: w })}
                className={`rounded-xl border py-2 text-sm font-semibold capitalize ${c.warmth === w ? "border-indigo-600 bg-indigo-600 text-white" : "border-slate-300 dark:border-slate-700"}`}
              >
                {w}
              </button>
            ))}
          </div>
        </div>
      </Section>

      <Section title="Tags">
        <div className="flex flex-wrap gap-2">
          {[...new Set([...SUGGESTED_TAGS, ...c.tags])].map((t) => (
            <button
              key={t}
              onClick={() => toggleTag(t)}
              className={`rounded-full border px-3 py-1 text-sm ${c.tags.includes(t) ? "border-indigo-600 bg-indigo-600 text-white" : "border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-300"}`}
            >
              #{t}
            </button>
          ))}
        </div>
        <form
          className="mt-2 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            toggleTag(newTag);
            setNewTag("");
          }}
        >
          <input className="field py-2" value={newTag} onChange={(e) => setNewTag(e.target.value)} placeholder="New tag" />
          <button className="btn-ghost py-2">Add</button>
        </form>
      </Section>

      <Section title="Contact details">
        <Row label="Phone"><Input field="phone" c={c} type="tel" /></Row>
        <Row label="Email"><Input field="email" c={c} type="email" /></Row>
        <Row label="LinkedIn"><Input field="linkedin" c={c} placeholder="URL or username" /></Row>
        <Row label="X"><Input field="x" c={c} placeholder="@handle" /></Row>
        <Row label="Instagram"><Input field="instagram" c={c} placeholder="@handle" /></Row>
        <Row label="Website"><Input field="website" c={c} type="url" /></Row>
      </Section>

      <MediaSection c={c} media={media ?? []} />

      <div className="flex justify-between pt-4 text-sm">
        {c.status === "complete" ? (
          <button className="text-slate-500" onClick={() => save({ status: "draft" })}>Move back to “needs details”</button>
        ) : <span />}
        <button
          className="text-red-600"
          onClick={async () => {
            if (confirm(`Delete ${c.name}?`)) {
              await deleteContact(c.id);
              router.replace("/contacts");
            }
          }}
        >
          Delete
        </button>
      </div>
      <p className="text-xs text-slate-400">Added {new Date(c.createdAt).toLocaleString()}</p>
    </div>
  );
}

type InputProps = {
  field: TextField;
  c: Contact;
  multiline?: boolean;
  voice?: boolean;
  className?: string;
  placeholder?: string;
  type?: string;
};

/**
 * Text input that saves to the phone when you leave the field. Re-keyed on the
 * stored value so voice input or a sync from another device shows up.
 */
function Input({ voice, ...props }: InputProps) {
  const { c, field } = props;
  return (
    <>
      <InputBox key={c[field] ?? ""} {...props} />
      {voice && (
        <div className="mt-2">
          <VoiceButton
            onText={async (t) => {
              const cur = (await db.contacts.get(c.id))?.[field];
              await updateContact(c.id, { [field]: cur ? `${cur} ${t}` : t });
            }}
            onAudio={(blob) => addMedia(c.id, { kind: "voice", blob })}
          />
        </div>
      )}
    </>
  );
}

function InputBox({ field, c, multiline, className, ...rest }: Omit<InputProps, "voice">) {
  const [value, setValue] = useState(c[field] ?? "");
  const commit = () => {
    const v = value.trim();
    if (v === (c[field] ?? "")) return;
    if (field === "name" && !v) return setValue(c.name);
    updateContact(c.id, { [field]: v || undefined });
  };
  const props = {
    className: className ?? "field",
    value,
    onBlur: commit,
    ...rest,
  };
  return multiline ? (
    <textarea {...props} rows={2} onChange={(e) => setValue(e.target.value)} />
  ) : (
    <input {...props} onChange={(e) => setValue(e.target.value)} />
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500">{title}</h2>
      <div className="space-y-3">{children}</div>
    </section>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      {children}
    </label>
  );
}

function Action({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className="btn-ghost px-3 py-2 text-sm">
      {children}
    </a>
  );
}

const MAX_FILE_BYTES = 25 * 1024 * 1024;

function MediaSection({ c, media }: { c: Contact; media: Media[] }) {
  const photoRef = useRef<HTMLInputElement>(null);
  const cardRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [viewing, setViewing] = useState<Media>();
  const [error, setError] = useState<string>();

  const images = media.filter((m) => m.kind === "photo" || m.kind === "card");
  const voices = media.filter((m) => m.kind === "voice");
  const docs = media.filter((m) => m.kind === "doc");

  async function onImage(e: React.ChangeEvent<HTMLInputElement>, kind: "photo" | "card") {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const blob = await (kind === "card" ? compressCard(file) : compressImage(file)).catch(() => file);
    await addMedia(c.id, { kind, blob });
  }

  async function onFiles(e: React.ChangeEvent<HTMLInputElement>) {
    const files = [...(e.target.files ?? [])];
    e.target.value = "";
    setError(undefined);
    const tooBig = files.filter((f) => f.size > MAX_FILE_BYTES);
    if (tooBig.length) setError(`Skipped (over 25 MB): ${tooBig.map((f) => f.name).join(", ")}`);
    for (const f of files.filter((f) => f.size <= MAX_FILE_BYTES)) {
      await addMedia(c.id, { kind: "doc", blob: f, fileName: f.name });
    }
  }

  async function remove(m: Media, what: string) {
    if (!confirm(`Delete this ${what}?`)) return;
    await deleteMedia(m.id);
    setViewing(undefined);
  }

  return (
    <Section title="Photos & files">
      <input ref={photoRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => onImage(e, "photo")} />
      <input ref={cardRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => onImage(e, "card")} />
      <input ref={fileRef} type="file" multiple className="hidden" onChange={onFiles} />
      <div className="grid grid-cols-3 gap-2">
        <button className="btn-ghost px-2 py-2 text-sm" onClick={() => photoRef.current?.click()}>+ Photo</button>
        <button className="btn-ghost px-2 py-2 text-sm" onClick={() => cardRef.current?.click()}>+ Card</button>
        <button className="btn-ghost px-2 py-2 text-sm" onClick={() => fileRef.current?.click()}>+ File</button>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}

      {images.length > 0 && (
        <div className="grid grid-cols-3 gap-2">
          {images.map((m) => (
            <button key={m.id} className="relative" onClick={() => setViewing(m)}>
              <BlobImg blob={m.blob} className="aspect-square w-full rounded-xl object-cover" />
              {m.kind === "card" && (
                <span className="absolute bottom-1 left-1 rounded bg-black/60 px-1.5 text-[11px] font-semibold text-white">card</span>
              )}
            </button>
          ))}
        </div>
      )}

      {voices.map((m) => (
        <div key={m.id} className="card flex items-center gap-2 p-2">
          <BlobAudio blob={m.blob} className="h-10 min-w-0 flex-1" />
          <button className="px-2 text-slate-400" aria-label="Delete voice clip" onClick={() => remove(m, "voice clip")}>✕</button>
        </div>
      ))}

      {docs.map((m) => (
        <div key={m.id} className="card flex items-center gap-3 p-3">
          <span className="rounded-lg bg-slate-100 px-2 py-1 text-xs font-bold uppercase text-slate-500 dark:bg-slate-800">
            {m.fileName?.split(".").pop()?.slice(0, 4) || "file"}
          </span>
          <button className="min-w-0 flex-1 text-left" onClick={() => openBlob(m.blob, m.fileName)}>
            <div className="truncate text-sm font-medium">{m.fileName ?? "Attachment"}</div>
            <div className="text-xs text-slate-500">{formatBytes(m.blob.size)} · tap to open</div>
          </button>
          <button className="px-2 text-slate-400" aria-label="Delete file" onClick={() => remove(m, "file")}>✕</button>
        </div>
      ))}

      {viewing && (
        <div className="fixed inset-0 z-40 flex flex-col bg-black/95" onClick={() => setViewing(undefined)}>
          <div className="flex justify-between p-4 pt-[max(1rem,env(safe-area-inset-top))] text-white">
            <button onClick={() => setViewing(undefined)}>✕ Close</button>
            <button
              className="text-red-400"
              onClick={(e) => {
                e.stopPropagation();
                remove(viewing, viewing.kind === "card" ? "card photo" : "photo");
              }}
            >
              Delete
            </button>
          </div>
          <div className="flex min-h-0 flex-1 items-center justify-center p-2">
            <BlobImg blob={viewing.blob} className="max-h-full max-w-full object-contain" />
          </div>
        </div>
      )}
    </Section>
  );
}

function openBlob(blob: Blob, name?: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name ?? "attachment";
  a.rel = "noopener";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

function normalizeUrl(v: string, prefix: string) {
  if (/^https?:\/\//i.test(v)) return v;
  if (v.includes(".")) return `https://${v}`;
  return `https://${prefix}${v.replace(/^@/, "")}`;
}
