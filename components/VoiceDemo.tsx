"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { AnalyzeResponse, TranscriptTurn } from "@/lib/types";

type SpeechRecognitionCtor = new () => {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

function getSpeechRecognition(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as Record<string, unknown>;
  return (w.SpeechRecognition as SpeechRecognitionCtor) ?? (w.webkitSpeechRecognition as SpeechRecognitionCtor) ?? null;
}

const QUICK = ["BONK", "SOL", "What is WIF worth?", "Text me the memo", "What can you do?"];

export default function VoiceDemo() {
  const [callId, setCallId] = useState<string | null>(null);
  const [turns, setTurns] = useState<TranscriptTurn[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceOn, setVoiceOn] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<AnalyzeResponse | null>(null);
  const [memo, setMemo] = useState<string | null>(null);
  const [micSupported, setMicSupported] = useState(false);
  const [callActive, setCallActive] = useState(false);
  const recogRef = useRef<InstanceType<SpeechRecognitionCtor> | null>(null);
  const callIdRef = useRef<string | null>(null);
  const loadingRef = useRef(false);
  const logRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMicSupported(getSpeechRecognition() !== null);
  }, []);

  // Deep-link a sample call for screenshots / judges: ?sample=bonk runs one
  // BONK briefing; ?sample=full runs BONK → memo → callback → goodbye.
  const sampledRef = useRef(false);
  useEffect(() => {
    if (sampledRef.current || typeof window === "undefined") return;
    const sample = new URLSearchParams(window.location.search).get("sample");
    if (!sample) return;
    sampledRef.current = true;
    const greeting: TranscriptTurn = {
      id: "0",
      at: new Date().toISOString(),
      speaker: "agent",
      text: "Hello, this is the Solana Token Hotline. Tell me a token ticker or a Solana contract address — for example, say BONK — and I will give you a live due-diligence briefing: price, market cap, liquidity and a risk score. You can also ask me to text you the memo, call you back, or take a voice note.",
    };
    setTurns([greeting]);
    setCallActive(true);
    const steps = sample === "full"
      ? ["BONK", "text me the memo", "call me back at +1 555 010 1234", "goodbye"]
      : ["BONK"];
    let i = 0;
    const runNext = () => {
      if (i >= steps.length) return;
      void sendTurn(steps[i]);
      i += 1;
      setTimeout(runNext, 2500);
    };
    setTimeout(runNext, 800);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight });
  }, [turns]);

  const speak = useCallback(
    (text: string) => {
      if (!voiceOn || typeof window === "undefined" || !("speechSynthesis" in window)) return;
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = "en-US";
      u.rate = 1;
      window.speechSynthesis.speak(u);
    },
    [voiceOn],
  );

  async function sendTurn(text: string) {
    const utterance = text.trim();
    if (!utterance || loadingRef.current) return;
    loadingRef.current = true;
    setLoading(true);
    setError(null);
    setInput("");
    try {
      const res = await fetch("/api/agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ utterance, callId: callIdRef.current ?? undefined }),
      });
      const data = (await res.json()) as {
        reply?: string;
        callId?: string;
        turns?: TranscriptTurn[];
        analysis?: AnalyzeResponse | null;
        memo?: string | null;
        endCall?: boolean;
        error?: string;
      };
      if (!res.ok) {
        setError(data.error ?? `Agent failed (HTTP ${res.status}).`);
        return;
      }
      setCallId(data.callId ?? null);
      callIdRef.current = data.callId ?? null;
      setTurns(data.turns ?? []);
      setCallActive(!(data.endCall ?? false));
      if (data.reply) speak(data.reply);
      if (data.analysis) setAnalysis(data.analysis);
      if (data.memo) setMemo(data.memo);
      if (data.endCall) {
        if (typeof window !== "undefined" && "speechSynthesis" in window) {
          // let the goodbye finish speaking, then stop
        }
      }
    } catch {
      setError("Could not reach the agent. Check the dev server and try again.");
    } finally {
      loadingRef.current = false;
      setLoading(false);
    }
  }

  function startCall() {
    const greeting: TranscriptTurn = {
      id: "0",
      at: new Date().toISOString(),
      speaker: "agent",
      text: "Hello, this is the Solana Token Hotline. Tell me a token ticker or a Solana contract address — for example, say BONK — and I will give you a live due-diligence briefing: price, market cap, liquidity and a risk score. You can also ask me to text you the memo, call you back, or take a voice note.",
    };
    setTurns([greeting]);
    setCallId(null);
    callIdRef.current = null;
    setAnalysis(null);
    setMemo(null);
    setCallActive(true);
    speak(greeting.text);
  }

  function endCall() {
    void sendTurn("goodbye");
  }

  function toggleMic() {
    const Ctor = getSpeechRecognition();
    if (!Ctor) {
      setError("Voice input is not supported in this browser — type your message instead. Chrome and Edge support microphone input here.");
      return;
    }
    if (listening) {
      recogRef.current?.stop();
      setListening(false);
      return;
    }
    const recog = new Ctor();
    recog.lang = "en-US";
    recog.interimResults = false;
    recog.continuous = false;
    recog.onresult = (e) => {
      const transcript = e.results[0]?.[0]?.transcript ?? "";
      if (transcript) void sendTurn(transcript);
    };
    recog.onerror = (e) => {
      setListening(false);
      if (e.error !== "aborted") setError(`Microphone error (${e.error}). You can type instead — the typed chat runs the exact same agent.`);
    };
    recog.onend = () => setListening(false);
    recogRef.current = recog;
    setListening(true);
    recog.start();
  }

  return (
    <section id="demo" className="rounded-2xl border border-ink-700 bg-ink-900 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-white">Try the hotline — in your browser</h2>
          <p className="mt-1 max-w-2xl text-sm text-slate-400">
            No phone needed. Talk into your mic (Chrome/Edge) or type — both run
            the exact same agent turn loop a real caller would reach through
            Twilio Conversation Relay. The agent answers with live CoinGecko data.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-300">
            <input type="checkbox" checked={voiceOn} onChange={(e) => setVoiceOn(e.target.checked)} className="accent-emerald-400" />
            Agent voice
          </label>
          {!callActive ? (
            <button onClick={startCall} className="rounded-full bg-hotline px-4 py-2 text-sm font-semibold text-white hover:opacity-90">
              ☎ Start a call
            </button>
          ) : (
            <button onClick={endCall} className="rounded-full bg-ink-700 px-4 py-2 text-sm font-semibold text-white hover:bg-ink-600">
              End call
            </button>
          )}
        </div>
      </div>

      {!micSupported && (
        <p className="mt-3 rounded-lg bg-ink-800 px-3 py-2 text-xs text-amber-300">
          Microphone speech recognition is not available in this browser — typed chat below runs the same agent.
        </p>
      )}

      {/* Transcript */}
      <div ref={logRef} className="mt-4 h-80 overflow-y-auto rounded-xl bg-ink-950 p-4" aria-live="polite">
        {turns.length === 0 ? (
          <p className="text-sm text-slate-500">
            Press “Start a call”, then say or type a token — try <span className="font-mono text-accent">BONK</span>.
            The live transcript appears here, exactly as it would be logged for a phone call.
          </p>
        ) : (
          <ul className="space-y-3">
            {turns.map((t) => (
              <li key={t.id} className={`flex ${t.speaker === "caller" ? "justify-end" : "justify-start"}`}>
                <div className={`max-w-[85%] rounded-2xl px-4 py-2 text-sm leading-relaxed ${t.speaker === "caller" ? "bg-solana/80 text-white" : "bg-ink-800 text-slate-200"}`}>
                  <p className="mb-0.5 text-[11px] font-semibold uppercase tracking-wide opacity-70">
                    {t.speaker === "caller" ? "Caller" : "Hotline agent"}
                    {t.intent ? ` · ${t.intent.replace("_", " ")}` : ""}
                  </p>
                  <p className="whitespace-pre-line">{t.text}</p>
                </div>
              </li>
            ))}
            {loading && (
              <li className="flex justify-start">
                <div className="animate-pulse rounded-2xl bg-ink-800 px-4 py-2 text-sm text-slate-400">Agent is checking live data…</div>
              </li>
            )}
          </ul>
        )}
      </div>

      {error && <p className="mt-3 rounded-lg bg-red-950/60 px-3 py-2 text-sm text-red-300">{error}</p>}

      {/* Input row */}
      <form
        className="mt-4 flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void sendTurn(input);
        }}
      >
        <button
          type="button"
          onClick={toggleMic}
          disabled={!callActive && turns.length === 0}
          className={`rounded-full px-4 py-2 text-sm font-semibold ${listening ? "bg-red-500 text-white" : "bg-ink-700 text-white hover:bg-ink-600"} disabled:opacity-40`}
        >
          {listening ? "● Listening… tap to stop" : "🎙 Speak"}
        </button>
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder='Type what you would say — e.g. "What is BONK worth?"'
          className="min-w-0 flex-1 rounded-full border border-ink-600 bg-ink-950 px-4 py-2 text-sm text-white placeholder:text-slate-500 focus:border-accent focus:outline-none"
          aria-label="Type a message to the hotline agent"
        />
        <button type="submit" disabled={loading || !input.trim()} className="rounded-full bg-accent px-5 py-2 text-sm font-bold text-ink-950 hover:opacity-90 disabled:opacity-40">
          Send
        </button>
      </form>

      <div className="mt-3 flex flex-wrap gap-2">
        {QUICK.map((q) => (
          <button key={q} onClick={() => void sendTurn(q)} disabled={loading} className="rounded-full border border-ink-600 bg-ink-800 px-3 py-1 text-xs text-slate-300 hover:border-accent hover:text-accent disabled:opacity-40">
            {q}
          </button>
        ))}
      </div>

      {/* Result + memo */}
      {analysis && (
        <div className="mt-6 grid gap-4 lg:grid-cols-2">
          <div className="rounded-xl border border-ink-700 bg-ink-950 p-4">
            <h3 className="font-bold text-white">
              {analysis.token?.name ?? "Token"} ({analysis.token?.symbol?.toUpperCase() ?? "?"})
            </h3>
            <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
              <div><dt className="text-slate-500">Price</dt><dd className="font-mono text-white">{analysis.priceUsd != null ? `$${analysis.priceUsd}` : "not available"}</dd></div>
              <div><dt className="text-slate-500">24h change</dt><dd className="font-mono text-white">{analysis.priceChange24h != null ? `${analysis.priceChange24h.toFixed(2)}%` : "not available"}</dd></div>
              <div><dt className="text-slate-500">Market cap</dt><dd className="font-mono text-white">{analysis.marketCap != null ? `$${Math.round(analysis.marketCap).toLocaleString()}` : "not available"}</dd></div>
              <div><dt className="text-slate-500">24h volume</dt><dd className="font-mono text-white">{analysis.volume24h != null ? `$${Math.round(analysis.volume24h).toLocaleString()}` : "not available"}</dd></div>
              <div><dt className="text-slate-500">Liquidity</dt><dd className="font-mono text-white">{analysis.liquidityUsd != null ? `$${Math.round(analysis.liquidityUsd).toLocaleString()}` : "not available"}</dd></div>
              <div><dt className="text-slate-500">Risk score</dt><dd className="font-mono text-white">{analysis.riskScore != null ? `${analysis.riskScore}/100` : "not available"}</dd></div>
            </dl>
            {analysis.redFlags && analysis.redFlags.length > 0 && (
              <ul className="mt-3 list-disc space-y-1 pl-5 text-xs text-amber-200/90">
                {analysis.redFlags.map((f, i) => <li key={i}>{typeof f === "string" ? f : (f as { message?: string }).message ?? ""}</li>)}
              </ul>
            )}
            <p className="mt-3 text-xs text-slate-500">
              Sources:{" "}
              {analysis.sources?.map((s) => (
                <a key={s.url} href={s.url ?? "#"} target="_blank" rel="noopener noreferrer" className="mr-2 text-accent underline-offset-2 hover:underline">{s.label}</a>
              ))}
            </p>
          </div>
          {memo && (
            <div className="rounded-xl border border-ink-700 bg-ink-950 p-4">
              <h3 className="font-bold text-white">Memo — what “text me the memo” sends</h3>
              <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-300">{memo}</p>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
