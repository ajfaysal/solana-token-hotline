import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** GET /api/health → { status, mode, coingecko } */
export async function GET() {
  return NextResponse.json({
    status: "ok",
    mode: process.env.TWILIO_ACCOUNT_SID ? "twilio-configured" : "demo",
    coingecko: { mode: process.env.COINGECKO_API_KEY ? "key" : "public" },
    llm: { configured: Boolean(process.env.OPENAI_API_KEY), required: false },
    relayWsUrl: process.env.RELAY_WS_URL ?? null,
  });
}
