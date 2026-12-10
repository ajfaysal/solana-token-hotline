import { NextResponse } from "next/server";
import { listCalls, recordCall, getCall } from "@/lib/callLog";
import type { CallRecord } from "@/lib/types";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** GET /api/calls — the call log (transcripts included). */
export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get("id");
  if (id) {
    const rec = getCall(id);
    if (!rec) return NextResponse.json({ error: "Call not found." }, { status: 404 });
    return NextResponse.json(rec);
  }
  return NextResponse.json({ calls: listCalls() });
}

/** POST /api/calls — store a finished browser-demo call record. */
export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }
  const rec = body as CallRecord;
  if (!rec || typeof rec.id !== "string" || !Array.isArray(rec.turns)) {
    return NextResponse.json({ error: "Body must be a call record with id and turns." }, { status: 400 });
  }
  recordCall(rec);
  return NextResponse.json({ ok: true, id: rec.id });
}
