import { NextResponse } from "next/server";
import { buildTwiml, demoWsUrl } from "@/lib/twiml";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * GET /api/twiml — the voice webhook Twilio calls when the hotline
 * number is dialled. Returns TwiML <Connect><ConversationRelay>.
 * In demo mode (no RELAY_WS_URL set) the WebSocket URL is derived
 * from the request origin with a /relay path.
 */
export async function GET(req: Request) {
  const origin = new URL(req.url).origin;
  const wsUrl = process.env.RELAY_WS_URL ?? demoWsUrl(origin);
  const xml = buildTwiml({ wsUrl });
  return new NextResponse(xml, {
    status: 200,
    headers: { "Content-Type": "text/xml" },
  });
}
