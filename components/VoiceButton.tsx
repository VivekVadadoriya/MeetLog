"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Tap to talk, tap to stop.
 *  - Online + Chrome: live speech-to-text (Web Speech API, free). Each finished
 *    phrase is passed to onText.
 *  - Offline (Chrome's recognizer needs the network) or unsupported: records an
 *    audio clip and passes it to onAudio, so the memory is never lost.
 */

type SRResult = { isFinal: boolean; 0: { transcript: string } };
type SREvent = { resultIndex: number; results: ArrayLike<SRResult> };
type SRErrorEvent = { error: string };
interface SR {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: SREvent) => void) | null;
  onerror: ((e: SRErrorEvent) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type SRCtor = new () => SR;

function getSR(): SRCtor | undefined {
  if (typeof window === "undefined") return undefined;
  const w = window as unknown as { SpeechRecognition?: SRCtor; webkitSpeechRecognition?: SRCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}

const SILENCE_STOP_MS = 20_000;
const MAX_RECORDING_MS = 3 * 60_000;

export function VoiceButton({
  onText,
  onAudio,
  lang = "en-IN",
  label = "Speak",
}: {
  onText: (text: string) => void;
  onAudio?: (audio: Blob) => void;
  lang?: string;
  label?: string;
}) {
  const [mode, setMode] = useState<"idle" | "listening" | "recording">("idle");
  const [interim, setInterim] = useState("");
  const [error, setError] = useState<string>();

  const recRef = useRef<SR | null>(null);
  const wantRef = useRef(false);
  const silenceRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  const mrRef = useRef<MediaRecorder | null>(null);
  const maxRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  // keep latest callbacks without restarting the recognizer
  const cb = useRef({ onText, onAudio });
  useEffect(() => {
    cb.current = { onText, onAudio };
  });

  useEffect(() => () => stopAll(), []);

  function armSilenceTimer() {
    clearTimeout(silenceRef.current);
    silenceRef.current = setTimeout(stopAll, SILENCE_STOP_MS);
  }

  function stopAll() {
    wantRef.current = false;
    clearTimeout(silenceRef.current);
    clearTimeout(maxRef.current);
    recRef.current?.stop();
    if (mrRef.current?.state === "recording") mrRef.current.stop();
  }

  function start() {
    setError(undefined);
    const Ctor = getSR();
    if (Ctor && navigator.onLine) startDictation(Ctor);
    else if (cb.current.onAudio) startRecording();
    else setError("Voice typing needs internet.");
  }

  function startDictation(Ctor: SRCtor) {
    const r = new Ctor();
    r.lang = lang;
    r.interimResults = true;
    // Android Chrome duplicates text in continuous mode; restart per phrase instead.
    r.continuous = false;
    r.onresult = (e) => {
      armSilenceTimer();
      let live = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        const t = res[0].transcript.trim();
        if (res.isFinal) {
          if (t) cb.current.onText(t);
        } else live += res[0].transcript;
      }
      setInterim(live);
    };
    r.onerror = (e) => {
      if (e.error === "no-speech" || e.error === "aborted") return;
      if (e.error === "network" && cb.current.onAudio) {
        // lost connection mid-way: fall back to recording audio
        wantRef.current = false;
        recRef.current = null;
        startRecording();
        return;
      }
      wantRef.current = false;
      setError(
        e.error === "not-allowed" || e.error === "service-not-allowed"
          ? "Microphone permission is blocked for this site."
          : `Voice error: ${e.error}`,
      );
    };
    r.onend = () => {
      setInterim("");
      if (wantRef.current && recRef.current === r) {
        try {
          r.start();
          return;
        } catch {
          /* fall through */
        }
      }
      if (recRef.current === r) {
        recRef.current = null;
        setMode((m) => (m === "listening" ? "idle" : m));
      }
    };
    wantRef.current = true;
    recRef.current = r;
    r.start();
    armSilenceTimer();
    setMode("listening");
  }

  async function startRecording() {
    if (typeof MediaRecorder === "undefined" || !navigator.mediaDevices) {
      setError("Voice notes aren't supported in this browser.");
      setMode("idle");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      mr.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      mr.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        clearTimeout(maxRef.current);
        mrRef.current = null;
        setMode("idle");
        if (chunks.length) cb.current.onAudio?.(new Blob(chunks, { type: mr.mimeType || "audio/webm" }));
      };
      mrRef.current = mr;
      mr.start();
      maxRef.current = setTimeout(() => mr.state === "recording" && mr.stop(), MAX_RECORDING_MS);
      setMode("recording");
    } catch {
      setError("Couldn't access the microphone.");
      setMode("idle");
    }
  }

  const active = mode !== "idle";
  return (
    <div className="space-y-1">
      <button
        type="button"
        onClick={active ? stopAll : start}
        className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold ${
          active
            ? "animate-pulse bg-red-600 text-white"
            : "border border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
        }`}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          {active ? (
            <rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" />
          ) : (
            <>
              <rect x="9" y="3" width="6" height="11" rx="3" />
              <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
            </>
          )}
        </svg>
        {mode === "listening" ? "Listening… tap to stop" : mode === "recording" ? "Recording audio… tap to stop" : label}
      </button>
      {mode === "recording" && (
        <p className="text-xs text-slate-500">Offline, so this is saved as an audio clip on the person.</p>
      )}
      {interim && <p className="text-sm italic text-slate-500">{interim}</p>}
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  );
}
