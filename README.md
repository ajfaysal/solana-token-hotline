# Solana Token Hotline — Voice AI Agent

**Twilio Voice AI Hackathon — Track 1: The Voice AI Agent**
Hackathon: 1 Dec 2026 – 25 Jan 2027 5:00 PM PT · Winners announced 19 Feb 2027 ·
$30,000 cash · Track 1: 1st $7,500 / 2nd $3,000.

Call the hotline, say a token — `BONK` — and a voice AI agent answers with a
live due-diligence briefing: price, market cap, liquidity and a risk score,
from real CoinGecko data. Then it texts you the memo, books a callback, or
takes a voice note. No app, no wallet, no website — just a phone call.

## Run

```bash
npm install
npm run dev          # http://localhost:3000
npm run build        # production build — verified passing 2026-12-10
npm start            # serve the production build
npm test             # vitest: 47 tests (unit + live API)
npm run relay        # standalone Twilio Conversation Relay server (port 8080)
```

No API key is required — the public CoinGecko API works without one, and the
agent brain is a local rule-based engine. Copy `.env.example` to `.env.local`
only if you have keys to add (Twilio, OpenAI for optional rephrasing).

## What the agent does on a call

| Caller says | Agent does |
|---|---|
| "What is BONK worth?" / a Solana mint address | Live briefing: price, market cap, 24h volume, on-chain liquidity, 24h/7d moves, safety score 0–100 with red flags in plain English |
| "Text me the memo" | Written memo with every figure linked to its source (SMS on a live line; shown on screen in the browser demo) |
| "Call me back at +1 555 010 1234" | Books the callback, confirms the number, logs it on the call record |
| "Take a voice note: …" | Saves the note into the call log |
| "Repeat that" / "What can you do?" / "Goodbye" | Repeats the last reply / reads the menu / ends the call politely |

Every figure comes from live CoinGecko / GeckoTerminal data. Missing data is
spoken as "not available" — never invented.

## How a phone call flows

1. **Caller dials.** Twilio requests the voice webhook — `GET /api/twiml`
   (or the relay server's `GET /voice`).
2. **Conversation Relay connects.** The TwiML `<Connect><ConversationRelay>`
   opens a WebSocket to the relay server. Twilio streams speech-to-text; the
   agent replies as text, spoken back by TTS. Interruptible, DTMF enabled.
3. **Agent does real work.** Each utterance runs the turn loop:
   classify intent → live CoinGecko lookup → risk score → spoken briefing →
   memo, callback or voice note. Every turn is logged with its intent.

```
Caller ──phone──▶ Twilio ──GET /voice (TwiML)──▶ relay server
                      │                 │
                      │   WSS /relay    ▼
                      │   (Conversation Relay: setup/prompt/interrupt/dtmf)
                      │         agent turn loop (lib/agent.ts)
                      │         live data (lib/coingecko.ts)
                      ▼
                 spoken briefing (TTS) + call transcript log
```

## How Twilio is used

- **Conversation Relay** (`lib/twiml.ts`, `lib/relay.ts`, `server/relay.ts`):
  TwiML `<ConversationRelay url="wss://…/relay" ttsProvider="Google"
  voice="Google.en-US-Chirp3-HD-Charon" language="en-US"
  interruptible="true" dtmfDetection="true" />`. The relay server handles
  `setup`, `prompt`, `interrupt`, `dtmf` and `error` messages, runs the
  agent turn loop, and returns `text` messages (one per sentence, so
  barge-in stays responsive) plus `end` when the caller says goodbye.
- **No Twilio credentials are needed to run anything here.** TwiML
  generation and the relay loop make no Twilio API calls. Credentials
  (`TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_PHONE_NUMBER`) are
  read from env vars only, for the future SMS-memo step — never hardcoded,
  never logged, never committed.

### Going live — the one human step

1. Create a free Twilio trial account and get a trial phone number
   (the one step this build deliberately did not do: no account was created,
   no number was bought or rented, no money was spent).
2. Point the number's voice webhook at the public URL of `GET /api/twiml`
   (or the relay server's `GET /voice`), with `RELAY_WS_URL=wss://your-host/relay`
   set so the TwiML points at the relay server.
3. Dial the number. That is the whole integration — the code is already
   written and tested against a real WebSocket client speaking the
   Conversation Relay protocol (see `docs/TEST_RESULTS.md`).

## How CoinGecko data is used

`lib/coingecko.ts` (same proven client as Long Tail Lens) calls the public
REST API at `https://api.coingecko.com/api/v3` (optional key via
`COINGECKO_API_KEY`, sent as `x-cg-demo-api-key` only when set):

- `GET /search?query={q}` — resolve a ticker/name to a CoinGecko coin id.
- `GET /coins/{id}` — price, market cap, 24h volume, 24h/7d price change.
- `GET /coins/solana/contract/{address}` — resolve a Solana mint address.
- `GET /coins/{id}/market_chart?vs_currency=usd&days=7` — 7-day price history.
- GeckoTerminal `GET https://api.geckoterminal.com/api/v2/networks/solana/tokens/{address}`
  — on-chain pools, per-pool liquidity and price, token-level liquidity.

Rate limits (HTTP 429) surface as a clear error; the agent tells the caller
the data source is unavailable instead of guessing. Data by CoinGecko —
https://www.coingecko.com

## The agent brain

`lib/agent.ts` — provider-pluggable LLM layer, default demo mode is a local
rule-based engine (no API key needed):

- **Intent classification** — greeting, token lookup, text memo, callback,
  voice note, repeat, help, goodbye, fallback. Deterministic, tested.
- **Token extraction** — ticker, name, or bare Solana mint address from
  natural speech ("what is BONK worth?" → `BONK`).
- **Risk scoring** — `lib/scoring.ts`: 0–100 safety score computed only from
  the returned figures (liquidity, volume, price drops, market cap, pools).
  Mint/freeze authority is reported as "not verified via available data"
  with no score deduction — absence of data is not evidence of risk.
- **Spoken briefing + written memo** — every figure copied from the
  analysis, cited to its source URL.
- **Optional LLM phrasing** — `lib/llm.ts`: if `OPENAI_API_KEY` is set, the
  briefing is reworded for natural speech; the model is told to change no
  figure, and any failure falls back to the rule-based text. Never required.

## API contract

- `POST /api/analyze` `{input}` → token analysis (200 / 400 empty / 404 not
  found / 502 upstream unavailable). Same shape as Long Tail Lens.
- `POST /api/agent` `{utterance, callId?}` → `{reply, intent, endCall,
  analysis?, memo?, actions, turns}`. One turn of the voice agent; the
  browser demo and the relay server drive this same loop.
- `GET /api/twiml` → TwiML `<Connect><ConversationRelay>` (XML).
- `GET /api/calls` → call log with full transcripts; `GET /api/calls?id=…`
  → one call.
- `GET /api/health` → `{status, mode, coingecko, llm, relayWsUrl}`.
- Relay server: `GET /voice` (TwiML), `GET /health`, `WS /relay`.

## Browser demo

The dashboard at `/` has a working in-browser voice demo: microphone via
the Web Speech API (Chrome/Edge) plus a typed-chat fallback that runs the
exact same agent turn loop, a live transcript with classified intents, the
token result card, the written memo, and the call log. Deep links for
judges and screenshots: `/?sample=bonk` runs one BONK briefing;
`/?sample=full` runs BONK → memo → callback → goodbye.

## Screenshots

Captured 2026-12-10 from the live app at 1920×1080 (real captures, not mockups):

1. `public/screenshots/01-dashboard.png` — landing page, hero, demo section.
2. `public/screenshots/02-voice-demo-bonk.png` — live BONK briefing in the
   browser demo transcript: $0.000002, $166.2M market cap, $1.3M liquidity,
   risk 0/100.
3. `public/screenshots/03-call-transcript.png` — full-call transcript scrolled
   to the top plus the Bonk result card and the written memo with sources.

## Demo video

`demo-video.mp4` — ≤ 3 min, 1920×1080, H.264 + AAC. Narrated walkthrough
built from the three real screenshots above (recorded from the live app)
with a natural male voiceover (Helio voice, TTS) and on-screen section
captions, following `DEMO_SCRIPT.md`. It is a slideshow of real captures,
not a live screen recording — the screenshots are the actual app, and the
narration describes only what the app does. Narration audio on its own:
`narration.mp3`. No face, no live interview, no generated video. No phone
number appears in the video: the live phone line needs the one human step
(a Twilio trial number), and the video says so plainly.

## Tests

`npm test` — 47 tests, all passing 2026-12-10 (see `docs/TEST_RESULTS.md`):

- `tests/scoring.test.ts` (7) — risk scoring rules, null-score case, floors.
- `tests/agent.test.ts` (28) — intent classification, token/phone extraction,
  full turn loop with stubbed data, memo/callback/voice-note/goodbye,
  not-found handling, briefing/memo honesty.
- `tests/twiml-relay.test.ts` (8) — TwiML generation + XML escaping,
  Conversation Relay session: setup → prompt → memo → goodbye, interrupt,
  DTMF 0, empty prompt, side-effects on the call record.
- `tests/live.test.ts` (4) — live public CoinGecko: SOL, BONK, BONK by mint
  address, unknown token → NOT_FOUND.

One real bug was found and fixed during testing: the relay sentence-splitter
split decimal numbers ("$0.000002" → "$0." + "000002."). It now splits only
on a sentence-ending mark followed by a capital letter, verified over a live
WebSocket session.

## Known limitations

- **No live phone number yet** — the one human step (Twilio trial number).
  Everything else is implemented and tested; the relay server was verified
  end-to-end over a real WebSocket speaking the Conversation Relay protocol.
- Mint/freeze authority cannot be verified from CoinGecko/GeckoTerminal
  data — always "not verified via available data".
- Native SOL has no liquidity pool, so its liquidity reads as unknown and
  its risk score is 25/100 (Moderate) — the score measures only the data in
  front of it, not reputation.
- Ticker ambiguity is real: use the contract address for long-tail tokens
  whose ticker is shared with a bigger token.
- Public CoinGecko API is rate-limited; heavy use returns a clear error.
- The call log is in-memory (per process, nothing persisted) — swap
  `lib/callLog.ts` for a real store in production.
- In demo mode the "text me the memo" step shows the memo on screen instead
  of sending an SMS, because there is no Twilio number to send from.

## Structure

- `app/page.tsx` — dashboard: hero, browser voice demo, capabilities, call flow, call log
- `app/api/analyze|agent|health|twiml|calls/route.ts` — backend routes
- `components/VoiceDemo.tsx` — mic (Web Speech API) + typed chat, transcript, memo
- `components/CallLog.tsx` — call log with expandable transcripts
- `lib/agent.ts` — intent classification, token extraction, turn loop, briefing, memo
- `lib/coingecko.ts`, `lib/scoring.ts`, `lib/format.ts` — live data + risk scoring
- `lib/twiml.ts`, `lib/relay.ts`, `lib/callLog.ts` — TwiML, Conversation Relay, call log
- `lib/llm.ts` — optional OpenAI rephrasing (never required)
- `server/relay.ts` — standalone Twilio Conversation Relay server (HTTP + WS)
- `tests/` — vitest suite (47 tests)
- `DEMO_SCRIPT.md`, `SUBMISSION.md`, `docs/TEST_RESULTS.md`

## Submission checklist (for the owner, at submission time only)

- [ ] Create a public GitHub repo and push this folder (local git repo is
      ready; nothing has been pushed — repo creation is a human step)
- [ ] Create a free Twilio trial account + trial number, point its voice
      webhook at the public `/api/twiml` URL, set `RELAY_WS_URL`
- [ ] Deploy the app somewhere public so the demo link stays up during judging
- [ ] Submit on Devpost (Twilio Voice AI Hackathon, Track 1) with
      `demo-video.mp4` and the screenshots from `public/screenshots/`
- [ ] A phone number judges can call — the trial number from the step above
