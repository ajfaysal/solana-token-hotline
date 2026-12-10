import { NextResponse } from "next/server";
import { analyzeToken } from "@/lib/agent";
import { CoinGeckoError } from "@/lib/coingecko";
import type { AnalyzeResponse } from "@/lib/types";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON with an \"input\" string." } satisfies AnalyzeResponse, { status: 400 });
  }
  const input = typeof (body as { input?: unknown })?.input === "string" ? ((body as { input: string }).input ?? "").trim() : "";
  if (!input) {
    return NextResponse.json({ error: "Provide a token ticker (e.g. BONK) or a Solana mint address." } satisfies AnalyzeResponse, { status: 400 });
  }
  try {
    const a = await analyzeToken(input);
    return NextResponse.json({
      token: a.token,
      priceUsd: a.priceUsd,
      priceChange24h: a.priceChange24h,
      priceChange7d: a.priceChange7d,
      marketCap: a.marketCap,
      volume24h: a.volume24h,
      liquidityUsd: a.liquidityUsd,
      pools: a.pools,
      riskScore: a.riskScore,
      safetyScore: a.safetyScore,
      redFlags: a.redFlags.map((f) => f.message),
      memo: a.memo,
      sources: a.sources,
      mintAuthority: a.mintAuthority,
      freezeAuthority: a.freezeAuthority,
      analyzedAt: a.analyzedAt,
    } satisfies AnalyzeResponse);
  } catch (e) {
    if ((e as { code?: string }).code === "NOT_FOUND" || (e instanceof CoinGeckoError && e.status === 404)) {
      return NextResponse.json({ error: `No token found matching "${input}". Check the ticker or Solana address and try again.` } satisfies AnalyzeResponse, { status: 404 });
    }
    return NextResponse.json({ error: `Upstream data source unavailable: ${e instanceof Error ? e.message : "unknown error"}. Please try again shortly.` } satisfies AnalyzeResponse, { status: 502 });
  }
}
