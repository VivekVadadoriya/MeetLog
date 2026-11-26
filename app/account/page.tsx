"use client";

import { useRouter } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "@/lib/db";
import { supabase } from "@/lib/supabase";
import { clearLocalData, syncNow } from "@/lib/sync";
import { useAuth, useSyncState } from "@/components/AuthGate";
import { Login } from "@/components/Login";

export default function Account() {
  const router = useRouter();
  const { session, email } = useAuth();
  const sync = useSyncState();
  const counts = useLiveQuery(async () => ({
    contacts: await db.contacts.filter((c) => !c.deleted).count(),
    events: await db.events.filter((e) => !e.deleted).count(),
    files: await db.media.filter((m) => !m.deleted).count(),
    pending:
      (await db.contacts.where("dirty").equals(1).count()) +
      (await db.events.where("dirty").equals(1).count()) +
      (await db.media.where("dirty").equals(1).count()),
  }));

  async function signOut() {
    if (counts?.pending && !confirm(`${counts.pending} change(s) haven't reached the cloud yet and will be lost. Sign out anyway?`)) return;
    if (!counts?.pending && !confirm("Sign out and remove MeetLog data from this phone? It stays in your cloud account.")) return;
    await supabase.auth.signOut({ scope: "local" });
    await clearLocalData();
    router.replace("/");
    location.reload();
  }

  return (
    <div className="space-y-5">
      <header className="flex items-center justify-between">
        <button onClick={() => router.back()} className="text-indigo-600">‹ Back</button>
        <h1 className="font-semibold">Account & sync</h1>
        <span className="w-12" />
      </header>

      <section className="card space-y-1 p-4">
        <div className="text-sm text-slate-500">Signed in as</div>
        <div className="font-semibold">{email}</div>
        {!session && <div className="text-sm text-amber-600">Session expired. Sign in again to sync (your data is safe on this phone).</div>}
      </section>

      {!session && email && (
        <section className="card p-4">
          <Login reauth defaultEmail={email} />
        </section>
      )}

      <section className="card space-y-3 p-4">
        <div className="grid grid-cols-3 text-center">
          <Stat n={counts?.contacts} label="people" />
          <Stat n={counts?.events} label="events" />
          <Stat n={counts?.files} label="photos & files" />
        </div>
        <div className="text-sm">
          {counts?.pending ? (
            <span className="text-amber-600">{counts.pending} change(s) waiting to upload</span>
          ) : (
            <span className="text-emerald-600">Everything is backed up</span>
          )}
          {sync.lastSyncedAt && (
            <span className="text-slate-500"> · last sync {new Date(sync.lastSyncedAt).toLocaleTimeString()}</span>
          )}
        </div>
        {sync.status === "error" && <p className="text-sm text-red-600">Sync error: {sync.error}</p>}
        {sync.status === "offline" && <p className="text-sm text-slate-500">Offline. Will sync when you&apos;re back online.</p>}
        <button className="btn-ghost w-full" disabled={!session || sync.status === "syncing"} onClick={() => syncNow()}>
          {sync.status === "syncing" ? "Syncing…" : "Sync now"}
        </button>
      </section>

      <button className="w-full py-3 text-sm text-red-600" onClick={signOut}>
        Sign out of this phone
      </button>
    </div>
  );
}

function Stat({ n, label }: { n?: number; label: string }) {
  return (
    <div>
      <div className="text-2xl font-bold">{n ?? "–"}</div>
      <div className="text-xs text-slate-500">{label}</div>
    </div>
  );
}
