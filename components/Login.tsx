"use client";

import { useState } from "react";
import { supabase } from "@/lib/supabase";

/** Email magic link, plus a 6-digit code fallback (handy when the link opens in another browser). */
export function Login({ reauth = false, defaultEmail = "" }: { reauth?: boolean; defaultEmail?: string }) {
  const [email, setEmail] = useState(defaultEmail);
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(undefined);
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: location.origin + "/" },
    });
    setBusy(false);
    if (error) setError(error.message);
    else setSent(true);
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(undefined);
    const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: "email" });
    setBusy(false);
    if (error) setError(error.message);
  }

  return (
    <div className={reauth ? "" : "flex min-h-[80dvh] flex-col justify-center"}>
      {!reauth && (
        <div className="mb-8 text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icons/icon-192.png" alt="" className="mx-auto mb-4 h-16 w-16 rounded-2xl" />
          <h1 className="text-2xl font-bold">MeetLog</h1>
          <p className="text-slate-500">Remember everyone you meet.</p>
        </div>
      )}

      {!sent ? (
        <form onSubmit={send} className="space-y-3">
          <label className="block">
            <span className="label">Email</span>
            <input
              className="field"
              type="email"
              required
              autoComplete="email"
              inputMode="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
            />
          </label>
          <button className="btn-primary w-full" disabled={busy || !email.trim()}>
            {busy ? "Sending…" : "Email me a sign-in link"}
          </button>
        </form>
      ) : (
        <form onSubmit={verify} className="space-y-3">
          <p className="card p-4 text-sm">
            Check <b>{email}</b> and tap the link. Then come back here.
            <br />
            <span className="text-slate-500">If the email shows a 6-digit code, you can type it below instead.</span>
          </p>
          <input
            className="field text-center text-2xl tracking-[0.4em]"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
            placeholder="······"
          />
          <button className="btn-primary w-full" disabled={busy || code.length < 6}>
            {busy ? "Checking…" : "Sign in with code"}
          </button>
          <button type="button" className="w-full text-sm text-indigo-600" onClick={() => setSent(false)}>
            Use a different email / resend
          </button>
        </form>
      )}
      {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
    </div>
  );
}
