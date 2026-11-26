"use client";

import Link from "next/link";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "@/lib/db";
import { useAuth, useSyncState } from "./AuthGate";

export function SyncBadge() {
  const { session } = useAuth();
  const sync = useSyncState();
  const pending = useLiveQuery(
    async () =>
      (await db.contacts.where("dirty").equals(1).count()) +
      (await db.events.where("dirty").equals(1).count()) +
      (await db.media.where("dirty").equals(1).count()),
  );

  let dot = "bg-emerald-500";
  let text = "Synced";
  if (!session) {
    dot = "bg-amber-500";
    text = "Sign in to sync";
  } else if (sync.status === "syncing") {
    dot = "bg-sky-500 animate-pulse";
    text = "Syncing…";
  } else if (sync.status === "error") {
    dot = "bg-red-500";
    text = "Sync error";
  } else if (pending) {
    dot = "bg-amber-500";
    text = `${pending} on phone`;
  }

  return (
    <Link href="/account" className="flex items-center gap-1.5 rounded-full border border-slate-200 px-2.5 py-1 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-300">
      <span className={`h-2 w-2 rounded-full ${dot}`} />
      {text}
    </Link>
  );
}
