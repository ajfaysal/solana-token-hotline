# Test results — Solana Token Hotline

Tested 2026-12-10 ~12:05–12:12 UTC, live app via `npm start` (production
build, port 3101) and the standalone relay server (port 8081), public
CoinGecko API, no API key. All figures below are the real API responses at
that time; prices will differ at judging time — do not quote them as fixed.

## Unit + integration tests — 47 passed, 0 failed

`npm test` (vitest run, 2026-12-10 12:06 UTC):

- `tests/scoring.test.ts` — 7 passed: healthy token scores 100, very low
  liquidity penalised, 24h crash penalised, thin volume + micro-cap
  penalised, null scores when no usable data, no deduction for unverified
  mint/freeze authority, score floors at 0.
- `tests/agent.test.ts` — 28 passed: intent classification (14 cases),
  token/phone extraction, full turn loop with stubbed data (greeting,
  briefing with real figures, not-found, memo before/after briefing,
  callback with/without number, voice note, repeat, goodbye, fallback),
  spoken briefing and memo honesty (missing data → "not available").
- `tests/twiml-relay.test.ts` — 8 passed: TwiML generation + XML escaping,
  sentence chunking, full Conversation Relay session (setup → prompt →
  memo → goodbye with `end`), interrupt, DTMF 0, empty prompt, callback /
  voice-note side-effects on the call record.
- `tests/live.test.ts` — 4 passed (see live results below).

## Live token lookup — SOL — success

`POST /api/analyze {"input":"SOL"}` — 2026-12-10 12:07 UTC:

- Price $59.89, −1.20% 24h, −6.61% 7d
- Market cap $35.57B, 24h volume $3.92B
- Liquidity: unknown (null, 0 pools — native SOL has no pool)
- Risk 25/100, safety 75/100 (Moderate)
- Flags: liquidity unknown; no pools found; mint authority not verified;
  freeze authority not verified.

## Live token lookup — BONK — success

`POST /api/analyze {"input":"BONK"}` — 2026-12-10 12:07 UTC:

- Price $0.00000189, +0.63% 24h, −6.52% 7d
- Market cap $166.19M, 24h volume $483,582 (GeckoTerminal on-chain h24
  volume — the token-level figure used when pools exist)
- Liquidity $1.31M, 3 pools — top: Bonk / USDC on Meteora ($189,625)
- Risk 0/100, safety 100/100
- Flags: only mint/freeze authority not verified.
- Contract-address path also tested: mint
  `DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263` resolves to Bonk
  (live test, 2026-12-10 12:06 UTC).

## Negative cases

- `ZZZNOTATOKEN123` → 404, "No token found matching …" (live test + API check)
- Empty input → 400, "Provide a token ticker (e.g. BONK) or a Solana mint
  address."
- `GET /` renders the dashboard; `GET /api/health` → ok, demo mode, public
  CoinGecko; `GET /api/twiml` → valid Conversation Relay TwiML.

## Live agent turn loop — success

`POST /api/agent` sequence on one call id (2026-12-10 12:07 UTC):

- "what is BONK worth?" → token_lookup, spoken briefing with live figures
  ("Bonk, $BONK, is trading at $0.000002. Market cap $166.2 million… safety
  score is 100 out of 100, risk 0 out of 100…"), risk 0/100.
- "text me the memo" → text_memo, memoRequested = true.
- "call me back at +1 555 010 1234" → callback, number confirmed back.
- "goodbye" → goodbye, endCall = true.
- `GET /api/calls?id=…` → 9 turns, tokensDiscussed ["BONK"], memoSent true,
  callbackRequested true (+1 555 010 1234), status ended.

## Live Conversation Relay server — success

Standalone relay server (`npm run relay`, port 8081), real WebSocket client
speaking the Conversation Relay protocol (2026-12-10 12:07 UTC):

- `GET /health` → ok, demo mode, wsUrl ws://localhost:8081/relay.
- `GET /voice` → valid TwiML with Conversation Relay URL.
- WS: `setup` → greeting spoken; `prompt` "what is BONK worth?" → live
  BONK briefing; `prompt` "goodbye" → `end` message, call ended.
- **Bug found and fixed during this test:** the sentence-splitter split
  decimal numbers ("$0.000002" → "$0." + "000002."). It now splits only on
  a sentence-ending mark followed by a capital letter; re-verified over a
  live WebSocket session — "$0.000002.", "$166.2 million", "+0.63%" all
  arrive intact as single TTS tokens.

## Build

- `npm run build` verified passing 2026-12-10 (Next.js 14.2.5, 6 routes:
  `/`, `/_not-found`, `/api/agent`, `/api/analyze`, `/api/calls`,
  `/api/health`, `/api/twiml`).
- One build failure was fixed during the build: `tsconfig.json` needed an
  explicit `"target": "ES2017"` for Map iteration in `lib/callLog.ts`.
- One client crash was found and fixed via screenshot testing: `/api/agent`
  returned `redFlags` as objects, which React cannot render; the route now
  normalises them to strings (and the component is defensive too).

## Screenshots

Captured 2026-12-10 ~12:08–12:10 UTC from the live app at 1920×1080
(Playwright Chromium 131, real captures, not mockups):

1. `public/screenshots/01-dashboard.png` — landing page, hero, demo section.
2. `public/screenshots/02-voice-demo-bonk.png` — live BONK briefing in the
   browser demo transcript ($0.000002, $166.2M market cap, $1.3M liquidity,
   risk 0/100; figures at ~12:10 UTC: +0.47% 24h).
3. `public/screenshots/03-call-transcript.png` — full-call transcript plus
   the Bonk result card ($0.00000189, $166,167,514 mcap, $483,329 volume,
   $1,312,397 liquidity, risk 0/100) and the written memo with sources.
