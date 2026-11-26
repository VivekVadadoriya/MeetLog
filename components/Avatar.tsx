"use client";

import { useEffect, useRef } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "@/lib/db";

/** Photo-first everywhere (plan §4.4). Falls back to initials. */
export function Avatar({ contactId, name, size = 56 }: { contactId: string; name: string; size?: number }) {
  const photo = useLiveQuery(
    () => db.media.where({ contactId }).filter((m) => m.kind === "photo" && !m.deleted).first(),
    [contactId],
  );
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");

  return (
    <div
      className="flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-indigo-100 font-semibold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300"
      style={{ width: size, height: size, fontSize: size / 2.6 }}
    >
      {photo ? <BlobImg blob={photo.blob} className="h-full w-full object-cover" /> : initials || "?"}
    </div>
  );
}

/** <img> backed by a Blob from IndexedDB; the object URL is revoked on change/unmount. */
export function BlobImg({ blob, className, alt = "" }: { blob: Blob; className?: string; alt?: string }) {
  const ref = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const img = ref.current;
    if (!img) return;
    const url = URL.createObjectURL(blob);
    img.src = url;
    return () => URL.revokeObjectURL(url);
  }, [blob]);
  // eslint-disable-next-line @next/next/no-img-element
  return <img ref={ref} alt={alt} className={className} />;
}

/** <audio> backed by a Blob (voice notes). */
export function BlobAudio({ blob, className }: { blob: Blob; className?: string }) {
  const ref = useRef<HTMLAudioElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const url = URL.createObjectURL(blob);
    el.src = url;
    return () => URL.revokeObjectURL(url);
  }, [blob]);
  return <audio ref={ref} controls preload="metadata" className={className} />;
}
