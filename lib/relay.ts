/**
 * Conversation Relay session handling — pure, testable, transport-free.
 *
 * Twilio Conversation Relay sends JSON messages over the WebSocket:
 *   setup        — call metadata (callSid, from, to, …)
 *   prompt       — a speech-to-text result (voicePrompt) or DTMF input
 *   interrupt    — the caller interrupted the agent's speech
 *   dtmf         — a keypad press
 *   error        — a relay-side error
 *
 * The agent answers with `text` messages (spoken via TTS) and, at the
 * end of a call, `end`. This module owns the per-call state machine:
 * it turns relay messages into agent turns and agent turns into relay
 * messages, and records every turn in the call transcript. The
 * WebSocket transport itself lives in server/relay.ts; the browser
 * demo drives the same functions through /api/agent.
 */

import { emptyContext, handleTurn, GREETING, type AgentContext } from "./agent";
import type { AgentTurnResult, CallRecord, TranscriptTurn } from "./types";

export type RelayInbound =
  | { type: "setup"; callSid: string; from?: string; to?: string; customParameters?: Record<string, string> }
  | { type: "prompt"; voicePrompt?: string; lang?: string; last?: boolean }
  | { type: "interrupt"; utteranceUntilInterrupt?: string }
  | { type: "dtmf"; digits?: string }
  | { type: "error"; description?: string };

export type RelayOutbound =
  | { type: "text"; token: string; last: boolean }
  | { type: "end"; handoffData: string };

export interface RelaySession {
  callSid: string;
  from: string | null;
  to: string | null;
  ctx: AgentContext;
  record: CallRecord;
  interrupted: boolean;
  ended: boolean;
}

export function createSession(callSid: string, from?: string | null, to?: string | null): RelaySession {
  const now = new Date().toISOString();
  return {
    callSid,
    from: from ?? null,
    to: to ?? null,
    ctx: emptyContext(),
    record: {
      id: callSid,
      startedAt: now,
      endedAt: null,
      channel: "phone",
      callerId: from ?? null,
      turns: [],
      tokensDiscussed: [],
      memoSent: false,
      callbackRequested: false,
      callbackNumber: null,
      voiceNote: null,
      status: "active",
    },
    interrupted: false,
    ended: false,
  };
}

function addTurn(session: RelaySession, speaker: "caller" | "agent", text: string, intent?: AgentTurnResult["intent"] | null): void {
  const turn: TranscriptTurn = {
    id: `${session.record.turns.length + 1}`,
    at: new Date().toISOString(),
    speaker,
    text,
    intent: intent ?? null,
  };
  session.record.turns.push(turn);
}

/** Split a reply into TTS chunks; Conversation Relay speaks each `text` token. */
export function toOutboundMessages(reply: string): RelayOutbound[] {
  // One message per sentence keeps barge-in (interrupt) responsive.
  // Split only on a sentence-ending mark followed by a capital letter,
  // so decimals ("$0.000002", "+0.63%") are never split mid-number.
  const sentences = reply
    .split(/(?<=[.!?])\s+(?=[A-Z"“])/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  const chunks = sentences.length > 0 ? sentences : [reply];
  return chunks.map((s, i) => ({
    type: "text" as const,
    token: s,
    last: i === chunks.length - 1,
  }));
}

/**
 * Handle one inbound Conversation Relay message.
 * Returns the outbound messages to send back over the WebSocket.
 * `analyze` is injectable so tests can run without live APIs.
 */
export async function handleRelayMessage(
  session: RelaySession,
  msg: RelayInbound,
  analyze?: Parameters<typeof handleTurn>[2],
): Promise<RelayOutbound[]> {
  switch (msg.type) {
    case "setup": {
      session.from = msg.from ?? session.from;
      session.to = msg.to ?? session.to;
      addTurn(session, "agent", GREETING);
      return toOutboundMessages(GREETING);
    }
    case "prompt": {
      const utterance = (msg.voicePrompt ?? "").trim();
      if (!utterance) return [];
      addTurn(session, "caller", utterance);
      const result = await handleTurn(utterance, session.ctx, analyze);
      // Record the classified intent on the caller turn.
      const callerTurn = session.record.turns[session.record.turns.length - 1];
      if (callerTurn) callerTurn.intent = result.intent;
      addTurn(session, "agent", result.reply, result.intent);
      applySideEffects(session, result);
      if (result.endCall) {
        session.ended = true;
        session.record.status = "ended";
        session.record.endedAt = new Date().toISOString();
        return [...toOutboundMessages(result.reply), { type: "end", handoffData: JSON.stringify({ reason: "goodbye", callSid: session.callSid }) }];
      }
      return toOutboundMessages(result.reply);
    }
    case "interrupt": {
      session.interrupted = true;
      // The caller barged in; the next prompt carries the new utterance.
      return [];
    }
    case "dtmf": {
      const digits = msg.digits ?? "";
      if (digits === "0") {
        addTurn(session, "caller", "[pressed 0 — operator / repeat]");
        const reply = "Repeating the menu. Say a token ticker like BONK for a briefing, or say help to hear what I can do.";
        addTurn(session, "agent", reply);
        return toOutboundMessages(reply);
      }
      return [];
    }
    case "error": {
      // Relay-side error: log it as an agent turn so the transcript shows it.
      addTurn(session, "agent", `[relay error: ${msg.description ?? "unknown"}]`);
      return toOutboundMessages("Sorry — I hit a problem on the line. Please try calling again in a moment.");
    }
    default:
      return [];
  }
}

function applySideEffects(session: RelaySession, result: AgentTurnResult): void {
  const rec = session.record;
  if (result.actions.tokenSymbol && !rec.tokensDiscussed.includes(result.actions.tokenSymbol)) {
    rec.tokensDiscussed.push(result.actions.tokenSymbol);
  }
  if (result.actions.memoRequested) rec.memoSent = true;
  if (result.actions.callbackNumber) {
    rec.callbackRequested = true;
    rec.callbackNumber = result.actions.callbackNumber;
  }
  if (result.actions.voiceNote) rec.voiceNote = result.actions.voiceNote;
}
