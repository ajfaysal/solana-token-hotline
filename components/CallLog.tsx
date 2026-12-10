"use client";

import { useEffect, useState } from "react";
import type { CallRecord } from "@/lib/types";

export default function CallLog() {
  const [calls, setCalls] = useState<CallRecord[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const res = await fetch("/api/calls");
        const data = (await res.json()) as { calls?: CallRecord[] };
        if (!cancelled) setCalls(data.calls ?? []);
      } catch {
        /* call log is best-effort in the demo */
      }
    }
    load();
    const t = setInterval(load, 5000);
    return () => {
      cancelled = true;
      clearInterval(t);
    };
  }, []);

  if (calls.length === 0) {
    return (
      <p className="text-sm text-slate-500">
        No calls logged yet in this session. Start a browser demo call above, or
        connect a Twilio number — every call, phone or browser, is logged here
        with its full transcript.
      </p>
    );
  }

  return (
    <ul className="space-y-3">
      {calls.map((c) => (
        <li key={c.id} className="rounded-xl border border-ink-700 bg-ink-950 p-4">
          <button className="flex w-full flex-wrap items-center justify-between gap-2 text-left" onClick={() => setOpenId(openId === c.id ? null : c.id)}>
            <span className="text-sm font-semibold text-white">
              {c.channel === "phone" ? "☎ Phone call" : "💻 Browser demo"} · {new Date(c.startedAt).toLocaleString()}
            </span>
            <span className="text-xs text-slate-400">
              {c.turns.length} turns · {c.tokensDiscussed.join(", ") || "no token yet"} · {c.status}
              {c.memoSent ? " · memo sent" : ""}
              {c.callbackRequested ? ` · callback ${c.callbackNumber ?? ""}` : ""}
            </span>
          </button>
          {openId === c.id && (
            <ul className="mt-3 space-y-2 border-t border-ink-800 pt-3">
              {c.turns.map((t) => (
                <li key={t.id} className="text-sm">
                  <span className={t.speaker === "caller" ? "font-semibold text-solana" : "font-semibold text-accent"}>
                    {t.speaker === "caller" ? "Caller" : "Agent"}:
                  </span>{" "}
                  <span className="text-slate-300">{t.text}</span>
                </li>
              ))}
              {c.voiceNote && <li className="text-sm text-amber-200">Voice note: “{c.voiceNote}”</li>}
            </ul>
          )}
        </li>
      ))}
    </ul>
  );
}
