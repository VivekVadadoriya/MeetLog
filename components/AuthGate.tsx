"use client";

import { createContext, useContext, useEffect, useState, useSyncExternalStore } from "react";
import type { Session } from "@supabase/supabase-js";
import { liveQuery } from "dexie";
import { supabase } from "@/lib/supabase";
import { syncNow, syncStore } from "@/lib/sync";
import { db } from "@/lib/db";
import { Login } from "./Login";

type Auth = { session: Session | null; email?: string };
const AuthCtx = createContext<Auth>({ session: null });
export const useAuth = () => useContext(AuthCtx);
export const useSyncState = () => useSyncExternalStore(syncStore.subscribe, syncStore.get, syncStore.get);

/**
 * Shows the login screen until this device has signed in once. After that the app
 * always opens, even offline or with an expired session, so capture is never
 * blocked at an event. Sync simply waits until the session is valid again.
 */
export function AuthGate({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [knownEmail, setKnownEmail] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    db.settings.get("account").then((s) => setKnownEmail(s?.value ?? null));
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s);
      if (s?.user.email) {
        db.settings.put({ key: "account", value: s.user.email });
        setKnownEmail(s.user.email);
      }
      if (s && (event === "SIGNED_IN" || event === "INITIAL_SESSION")) {
        // strip the magic-link tokens from the address bar
        if (location.hash.includes("access_token")) history.replaceState(null, "", location.pathname);
        syncNow();
      }
    });
    return () => data.subscription.unsubscribe();
  }, []);

  // Background sync triggers: local edits (debounced), reconnect, app foregrounded, every 2 min.
  useEffect(() => {
    if (!session) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const sub = liveQuery(async () =>
      (await db.contacts.where("dirty").equals(1).count()) +
      (await db.events.where("dirty").equals(1).count()) +
      (await db.media.where("dirty").equals(1).count()),
    ).subscribe((n) => {
      clearTimeout(timer);
      if (n > 0) timer = setTimeout(syncNow, 1500);
    });
    const onVisible = () => document.visibilityState === "visible" && syncNow();
    window.addEventListener("online", syncNow);
    document.addEventListener("visibilitychange", onVisible);
    const interval = setInterval(syncNow, 120_000);
    return () => {
      sub.unsubscribe();
      clearTimeout(timer);
      clearInterval(interval);
      window.removeEventListener("online", syncNow);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [session]);

  if (knownEmail === undefined) return null; // reading local settings (a few ms)
  if (!session && !knownEmail) return <Login />;

  return (
    <AuthCtx.Provider value={{ session, email: session?.user.email ?? knownEmail ?? undefined }}>
      {children}
    </AuthCtx.Provider>
  );
}
