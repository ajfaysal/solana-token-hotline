import { NextResponse } from "next/server";
import { emptyContext, handleTurn, GREETING, type AgentContext } from "@/lib/agent";
import { rephraseBriefing } from "@/lib/llm";
import { getCall, recordCall } from "@/lib/callLog";
import type { AgentTurnResult, CallRecord, TranscriptTurn } from "@/lib/types";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * POST /api/agent — one turn of the voice agent.
 * Body: { utterance: string, callId?: string, channel?: "browser-demo" }
 * The browser demo and the relay server both drive the exact same
 * turn loop (lib/agent.ts). Per-call context lives in a module-level
 * map keyed by callId; the transcript is kept in the call log.
 *
 * Response: { reply, intent, endCall, analysis?, callId, memo? }
 */

const contexts = new Map<string, AgentContext>();

function newCallId(): string {
  return `demo-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON with an \"utterance\" string." }, { status: 400 });
  }
  const utterance = typeof (body as { utterance?: unknown })?.utterance === "string"
    ? ((body as { utterance: string }).utterance ?? "").trim()
    : "";
  if (!utterance) {
    return NextResponse.json({ error: "Provide an \"utterance\" string — what the caller said." }, { status: 400 });
  }
  const callId = typeof (body as { callId?: unknown })?.callId === "string" && (body as { callId: string }).callId
    ? (body as { callId: string }).callId
    : newCallId();

  let ctx = contexts.get(callId);
  let record = getCall(callId);
  if (!ctx || !record) {
    ctx = emptyContext();
    contexts.set(callId, ctx);
    record = {
      id: callId,
      startedAt: new Date().toISOString(),
      endedAt: null,
      channel: "browser-demo",
      callerId: null,
      turns: [{ id: "0", at: new Date().toISOString(), speaker: "agent", text: GREETING }],
      tokensDiscussed: [],
      memoSent: false,
      callbackRequested: false,
      callbackNumber: null,
      voiceNote: null,
      status: "active",
    } satisfies CallRecord;
    recordCall(record);
  }

  const callerTurn: TranscriptTurn = {
    id: `${record.turns.length}`,
    at: new Date().toISOString(),
    speaker: "caller",
    text: utterance,
  };
  record.turns.push(callerTurn);

  const result: AgentTurnResult = await handleTurn(utterance, ctx);
  callerTurn.intent = result.intent;

  // Optional natural phrasing: reword only, never change a figure.
  let reply = result.reply;
  if (result.analysis) {
    const rephrased = await rephraseBriefing(result.reply);
    if (rephrased) reply = rephrased;
  }

  const agentTurn: TranscriptTurn = {
    id: `${record.turns.length}`,
    at: new Date().toISOString(),
    speaker: "agent",
    text: reply,
    intent: result.intent,
  };
  record.turns.push(agentTurn);

  if (result.actions.tokenSymbol && !record.tokensDiscussed.includes(result.actions.tokenSymbol)) {
    record.tokensDiscussed.push(result.actions.tokenSymbol);
  }
  if (result.actions.memoRequested) record.memoSent = true;
  if (result.actions.callbackNumber) {
    record.callbackRequested = true;
    record.callbackNumber = result.actions.callbackNumber;
  }
  if (result.actions.voiceNote) record.voiceNote = result.actions.voiceNote;
  if (result.endCall) {
    record.status = "ended";
    record.endedAt = new Date().toISOString();
    contexts.delete(callId);
  }
  recordCall(record);

  return NextResponse.json({
    reply,
    intent: result.intent,
    endCall: result.endCall,
    callId,
    // Normalize to the AnalyzeResponse shape (redFlags as plain strings).
    analysis: result.analysis
      ? {
          token: result.analysis.token,
          priceUsd: result.analysis.priceUsd,
          priceChange24h: result.analysis.priceChange24h,
          priceChange7d: result.analysis.priceChange7d,
          marketCap: result.analysis.marketCap,
          volume24h: result.analysis.volume24h,
          liquidityUsd: result.analysis.liquidityUsd,
          pools: result.analysis.pools,
          riskScore: result.analysis.riskScore,
          safetyScore: result.analysis.safetyScore,
          redFlags: result.analysis.redFlags.map((f) => f.message),
          memo: result.analysis.memo,
          sources: result.analysis.sources,
          mintAuthority: result.analysis.mintAuthority,
          freezeAuthority: result.analysis.freezeAuthority,
          analyzedAt: result.analysis.analyzedAt,
        }
      : null,
    memo: result.analysis?.memo ?? null,
    actions: result.actions,
    turns: record.turns,
  });
}
