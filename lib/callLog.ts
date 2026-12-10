/**
 * In-memory call log.
 *
 * The hotline keeps every call's transcript in memory on the server
 * (phone calls via the relay server, browser demos via /api/calls).
 * This is a demo/hackathon store on purpose: no database, no PII
 * retention beyond the running process, nothing persisted to disk.
 * For production, swap this module for a real store — the API shape
 * (listCalls / recordCall / appendTurn) stays the same.
 */

import type { CallRecord, TranscriptTurn } from "./types";

const calls = new Map<string, CallRecord>();

export function listCalls(): CallRecord[] {
  return [...calls.values()].sort((a, b) => b.startedAt.localeCompare(a.startedAt));
}

export function getCall(id: string): CallRecord | undefined {
  return calls.get(id);
}

export function recordCall(record: CallRecord): CallRecord {
  calls.set(record.id, record);
  return record;
}

export function appendTurn(callId: string, turn: TranscriptTurn): CallRecord | undefined {
  const rec = calls.get(callId);
  if (!rec) return undefined;
  rec.turns.push(turn);
  return rec;
}

export function endCall(callId: string): CallRecord | undefined {
  const rec = calls.get(callId);
  if (!rec) return undefined;
  rec.status = "ended";
  rec.endedAt = new Date().toISOString();
  return rec;
}

/** Test helper: clear the in-memory log. */
export function clearCalls(): void {
  calls.clear();
}
