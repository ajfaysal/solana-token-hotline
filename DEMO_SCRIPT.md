# Demo Video Script — Solana Token Hotline (Twilio Voice AI Hackathon, Track 1)

**Target length:** 2:30 (150 seconds)
**Format:** Narrated walkthrough built from real screenshots of the live app
at `http://localhost:3101` (1920×1080), natural male voiceover (Helio voice,
TTS), on-screen section captions. It is a slideshow of real captures, not a
live screen recording — the screenshots are the actual running app, and the
narration describes only what the app does.
**Hackathon:** Twilio Voice AI Hackathon, Track 1: The Voice AI Agent
**What to show, in order:** the hotline concept, a live BONK briefing in the
browser demo, the memo + callback + goodbye transcript, the Twilio wiring.

> Recording notes: all figures quoted are the live CoinGecko figures visible
> in the screenshots at recording time (2026-12-10 ~12:10 UTC); prices will
> differ at judging time — do not quote them as fixed. Do not narrate
> anything the app does not actually do. Do not claim a live phone number
> exists: the video states plainly that the Twilio trial number is the one
> remaining human step.

---

## 0:00–0:25 — Intro / the problem

**On screen:** Screenshot 01 — dashboard hero.

**Narration (approx. 25 s):**
> "Solana has thousands of tokens, and the information you need about any of
> them is scattered across five different sites. Now imagine you could just
> phone someone and ask. This is the Solana Token Hotline — a voice AI agent
> for the Twilio Voice AI Hackathon. You call a number, say a token — BONK —
> and the agent answers with a live briefing: price, market cap, liquidity,
> and a risk score. No app, no wallet, no website. Just a phone call."

**Actions:** Hold on the hero; caption: "Solana Token Hotline — Track 1: The Voice AI Agent".

## 0:25–1:20 — Live demo: a BONK briefing

**On screen:** Screenshot 02 — browser voice demo, BONK briefing in the transcript.

**Narration:**
> "Here is the same agent running in the browser — the typed chat and the
> microphone run the exact same turn loop a real caller would reach through
> Twilio Conversation Relay. The caller says BONK. The agent checks live
> CoinGecko data and answers out loud: Bonk is trading at two millionths of
> a dollar, market cap about a hundred and sixty-six million, about one
> point three million dollars of on-chain liquidity across three pools. The
> safety score is a hundred out of a hundred — relatively few warning signs
> in the available data. And the score is mechanical: it only rewards what
> the data actually shows. If a figure is missing, the agent says so — it
> never invents a price."

**Actions:** Hold on the transcript; caption: "Live briefing — real CoinGecko data, nothing invented".
Point at the price, market cap, liquidity and risk score lines in the agent's reply.

## 1:20–2:00 — Memo, callback, goodbye

**On screen:** Screenshot 03 — full-call transcript, Bonk result card, written memo.

**Narration:**
> "The briefing is only half the job. The caller can ask for the written
> memo — on a live line it goes out by text message; here it appears on
> screen, every figure linked to its source. They can book a callback — call
> me back at this number — or dictate a voice note, hands free. The whole
> call is logged, turn by turn, with the intent the agent understood each
> time. That transcript is the audit trail: judges can read exactly what the
> agent heard, and exactly what it said."

**Actions:** Hold on the memo panel, then the result card; caption: "Memo · Callback · Voice note · Full transcript".

## 2:00–2:30 — The Twilio wiring + honest status

**On screen:** Back to screenshot 01 (dashboard), then the "How a phone call flows" section.

**Narration (approx. 30 s):**
> "Under the hood, it is real Twilio Conversation Relay: the voice webhook
> returns TwiML that connects the call to a WebSocket relay server, which
> runs the agent turn by turn — setup, prompt, interrupt, keypad — and speaks
> the replies back. One honest note: there is no live phone number in this
> video yet. No number was bought for this build — the Twilio trial number is
> the one remaining human step, and the code is already written and tested,
> waiting for it. The repo and the live demo are linked below. Do your own
> research — and let the agent do the boring part first."

**On screen (end card, hold 5 s):** Project name, GitHub repo URL, live demo URL,
"Data by CoinGecko · Twilio Voice AI Hackathon, Track 1".

---

## Pre-recording checklist

- [ ] `npm install` and `npm run build` pass; app loads at `http://localhost:3101`
- [ ] CoinGecko public API reachable (no key needed)
- [ ] BONK briefing returns live figures — verify in a rehearsal run and note
      the exact figures in `docs/TEST_RESULTS.md`
- [ ] Screenshots 01–03 in `public/screenshots/` are the current build
- [ ] Narration rendered with a natural male voice (Helio), `narration.mp3`
- [ ] Video is 1920×1080, ≤ 3 min, H.264 + AAC
- [ ] Video states plainly that the live phone number is the one remaining step
