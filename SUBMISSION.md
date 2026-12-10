# Devpost submission package — Solana Token Hotline

**Hackathon:** Twilio Voice AI Hackathon (Devpost)
**Track:** Track 1: The Voice AI Agent
**Dates:** 1 Dec 2026 – 25 Jan 2027 5:00 PM PT · Winners announced 19 Feb 2027
**Prizes:** $30,000 cash total · Track 1: 1st $7,500 / 2nd $3,000 · plus
6× Honourable Mentions $1,500 (10 winners total)
**Eligibility:** Bangladesh is NOT excluded (excluded: Brazil, Quebec,
Russia, Crimea, Cuba, Iran, North Korea, sanctioned territories).

## Title

**Solana Token Hotline**

## Tagline

Call a number, say a token, get a live due-diligence briefing — price,
market cap, liquidity and a risk score, spoken by a voice AI agent.

## Description

Solana has thousands of tokens, and the information you need about any of
them is scattered across five different sites. The Solana Token Hotline is a
voice AI agent you just phone: say a ticker or a Solana contract address,
and it answers with a live briefing — price, market cap, 24h volume,
on-chain liquidity and a 0–100 risk score — from real CoinGecko and
GeckoTerminal data. Then it texts you the written memo, books a callback,
or takes a voice note. No app, no wallet, no website — just a phone call.

Built on real Twilio Conversation Relay: the voice webhook returns TwiML
that connects the call to a WebSocket relay server, which runs the agent
turn by turn (setup, prompt, interrupt, DTMF) and speaks the replies back
via TTS. The agent brain is a provider-pluggable LLM layer whose default is
a local rule-based engine — no API key needed — with optional OpenAI
rephrasing that never changes a figure. Every figure comes from live data;
missing data is spoken as "not available", never invented. Every call is
logged with a full transcript and the intent the agent understood each time.

A working browser demo (microphone via Web Speech API + typed chat running
the exact same turn loop) is on the dashboard, so judges can try the agent
with no phone at all.

**Honest status:** the live phone line needs one human step — a Twilio trial
number pointed at the voice webhook. No number was bought or rented for this
build; the relay server, TwiML endpoint and Conversation Relay handling are
implemented and tested end-to-end over a real WebSocket speaking the
Conversation Relay protocol.

## Tech stack

Next.js 14 · React 18 · TypeScript · Tailwind CSS · Twilio Conversation
Relay (TwiML + WebSocket) · Node/Express-style relay server (`ws`) ·
CoinGecko public API + GeckoTerminal · Vitest (47 tests) · Web Speech API
(browser demo)

## What to submit (Devpost)

- [ ] Project title, tagline and description above
- [ ] Track: Track 1: The Voice AI Agent
- [ ] Public GitHub repo URL (create the repo first — see human steps)
- [ ] Demo video `demo-video.mp4` (≤ 3 min) — upload to YouTube/Vimeo and link
- [ ] Screenshots: `public/screenshots/01-dashboard.png`,
      `02-voice-demo-bonk.png`, `03-call-transcript.png`
- [ ] Live demo URL (deploy the app so it stays up during judging)
- [ ] **A phone number judges can call** — the Twilio trial number (human step)

## Judging criteria mapping

| Criterion | How this project meets it |
|---|---|
| Voice AI quality | Real Conversation Relay integration: barge-in (interrupt), DTMF, per-sentence TTS replies, natural spoken briefings, repeat/help/goodbye handling |
| Does real work | Live CoinGecko + GeckoTerminal lookups, risk scoring, sourced memo, callback booking, voice notes — not a scripted demo |
| Technical implementation | Full-stack: Next.js app + standalone relay server, 47 tests incl. live-API and real-WebSocket Conversation Relay tests, one real bug found & fixed in testing |
| User experience | One phone call replaces five websites; browser demo needs no phone; full transcript audit trail |
| Presentation | ≤ 3 min narrated video, 3 real screenshots, README + TEST_RESULTS with real figures |

## Human steps remaining (owner only — nothing here needs the agent)

1. **Create the public GitHub repo** (e.g. `ajfaysal/solana-token-hotline`)
   and push this folder. The local git repo is committed and clean; the
   GitHub App cannot create repos, so this is a manual step.
2. **Twilio trial number:** create a free Twilio trial account, get a trial
   phone number, set its voice webhook to the public `/api/twiml` URL and
   set `RELAY_WS_URL=wss://<your-host>/relay`. No money needs to be spent —
   a trial number is free.
3. **Deploy the app** (e.g. Vercel free tier) so the demo link and the relay
   WebSocket are public during judging.
4. **Submit on Devpost** from the owner's browser with the package above.
