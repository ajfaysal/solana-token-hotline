import VoiceDemo from "@/components/VoiceDemo";
import CallLog from "@/components/CallLog";

const CAPABILITIES = [
  {
    title: "Live token briefing",
    body: "Caller says a ticker or a Solana mint address. The agent pulls live price, market cap, 24h volume and on-chain liquidity from CoinGecko and GeckoTerminal — never invented, missing data is spoken as “not available”.",
  },
  {
    title: "Risk score, spoken",
    body: "A 0–100 safety score computed only from the figures just quoted, with red flags in plain English — thin liquidity, crashing price, micro-cap, unverified mint authority.",
  },
  {
    title: "Text me the memo",
    body: "After any briefing, the caller can ask for the written memo. On a live line it goes out by SMS to the caller number; in the demo it appears on screen, every figure linked to its source.",
  },
  {
    title: "Callback booking",
    body: "“Call me back at …” captures a number, confirms it back, and logs the callback on the call record. No number is ever dialled without the caller asking.",
  },
  {
    title: "Voice notes",
    body: "“Take a voice note …” records the caller’s note into the call log, so a trader can dictate a reminder hands-free and find it in the transcript later.",
  },
  {
    title: "Full call transcript",
    body: "Every turn is logged with its classified intent, for phone calls and browser demos alike. Judges can read exactly what the agent heard and said.",
  },
];

const STEPS = [
  { n: "1", title: "Caller dials", body: "Twilio answers and requests the voice webhook — GET /api/twiml (or the relay server's /voice)." },
  { n: "2", title: "Conversation Relay connects", body: "TwiML <Connect><ConversationRelay> opens a WebSocket to the relay server. Twilio streams speech-to-text; the agent replies as text, spoken back by TTS." },
  { n: "3", title: "Agent does real work", body: "Each utterance runs the turn loop: classify intent → live CoinGecko lookup → risk score → spoken briefing → memo, callback or voice note." },
];

export default function Home() {
  return (
    <div className="space-y-8">
      {/* Hero */}
      <section className="rounded-2xl border border-ink-700 bg-gradient-to-br from-ink-900 via-ink-900 to-[#2a0e1e] p-6 sm:p-10">
        <p className="text-xs font-bold uppercase tracking-widest text-hotline">Twilio Voice AI Hackathon · Track 1: The Voice AI Agent</p>
        <h1 className="mt-3 max-w-3xl text-3xl font-extrabold leading-tight tracking-tight text-white sm:text-5xl">
          Solana Token Hotline — due diligence, over the phone.
        </h1>
        <p className="mt-4 max-w-2xl text-base leading-relaxed text-slate-300 sm:text-lg">
          Call the hotline, say a token — <span className="font-mono text-accent">BONK</span> — and a voice AI
          agent answers with a live briefing: price, market cap, liquidity and a risk score,
          from real CoinGecko data. Then it texts you the memo, books a callback, or takes
          a voice note. No app, no wallet, no website — just a phone call.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <a href="#demo" className="rounded-full bg-hotline px-5 py-2.5 text-sm font-bold text-white hover:opacity-90">
            ☎ Try the browser demo
          </a>
          <a href="#how" className="rounded-full border border-ink-600 bg-ink-800 px-5 py-2.5 text-sm font-semibold text-white hover:border-accent">
            How it works
          </a>
        </div>
        <div className="mt-6 flex flex-wrap gap-2 text-xs">
          <span className="rounded-full bg-ink-800 px-3 py-1 text-slate-300">Demo mode — no Twilio account needed to try it</span>
          <span className="rounded-full bg-ink-800 px-3 py-1 text-slate-300">Live CoinGecko public API — no key required</span>
          <span className="rounded-full bg-ink-800 px-3 py-1 text-slate-300">Rule-based agent — works with no LLM key</span>
        </div>
      </section>

      {/* Demo */}
      <VoiceDemo />

      {/* Capabilities */}
      <section>
        <h2 className="text-2xl font-bold text-white">What the agent actually does on a call</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {CAPABILITIES.map((c) => (
            <div key={c.title} className="rounded-2xl border border-ink-700 bg-ink-900 p-5">
              <h3 className="font-bold text-white">{c.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-400">{c.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* How it works */}
      <section id="how" className="rounded-2xl border border-ink-700 bg-ink-900 p-6">
        <h2 className="text-xl font-bold text-white">How a phone call flows</h2>
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          {STEPS.map((s) => (
            <div key={s.n} className="rounded-xl bg-ink-950 p-4">
              <p className="flex h-8 w-8 items-center justify-center rounded-full bg-accent font-bold text-ink-950">{s.n}</p>
              <h3 className="mt-3 font-bold text-white">{s.title}</h3>
              <p className="mt-1 text-sm leading-relaxed text-slate-400">{s.body}</p>
            </div>
          ))}
        </div>
        <div className="mt-5 overflow-x-auto rounded-xl bg-ink-950 p-4">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">What Twilio receives — GET /api/twiml</p>
          <pre className="whitespace-pre text-xs leading-relaxed text-slate-300">{`<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Connect>
    <ConversationRelay url="wss://your-host/relay"
      ttsProvider="Google" voice="Google.en-US-Chirp3-HD-Charon"
      language="en-US" interruptible="true" dtmfDetection="true" />
  </Connect>
</Response>`}</pre>
          <p className="mt-2 text-xs text-slate-500">
            The WebSocket URL comes from <code className="font-mono text-slate-300">RELAY_WS_URL</code>. In demo mode
            the endpoint still renders — point a Twilio trial number&apos;s voice webhook at it to go live.
          </p>
        </div>
      </section>

      {/* Call log */}
      <section className="rounded-2xl border border-ink-700 bg-ink-900 p-6">
        <h2 className="text-xl font-bold text-white">Call log — every call, full transcript</h2>
        <p className="mt-1 text-sm text-slate-400">
          Phone calls (via the relay server) and browser demo calls share one log.
        </p>
        <div className="mt-4">
          <CallLog />
        </div>
      </section>

      {/* Demo mode notice */}
      <section className="rounded-2xl border border-amber-500/40 bg-amber-950/30 p-6">
        <h2 className="text-lg font-bold text-amber-200">Honest status: demo mode</h2>
        <p className="mt-2 text-sm leading-relaxed text-amber-100/80">
          Everything on this page is live: the agent, the live market data, the risk scoring,
          the transcript and the call log. The one thing that needs a human step is a real
          phone number — a Twilio trial number pointed at the voice webhook — because no
          number was bought or rented for this build (free project, no money spent).
          The relay server (<code className="font-mono">server/relay.ts</code>), the TwiML
          endpoint (<code className="font-mono">GET /api/twiml</code>) and the Conversation
          Relay message handling (<code className="font-mono">lib/relay.ts</code>) are all
          implemented and tested; they are waiting for a number, not for code.
        </p>
      </section>
    </div>
  );
}
