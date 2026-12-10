import { describe, expect, it } from "vitest";
import {
  classifyIntent,
  emptyContext,
  extractPhoneNumber,
  extractTokenQuery,
  handleTurn,
  buildSpokenBriefing,
  buildMemo,
} from "../lib/agent";
import type { TokenAnalysis } from "../lib/types";

function stubAnalysis(symbol = "BONK"): TokenAnalysis {
  return {
    token: { id: "bonk", symbol: symbol.toLowerCase(), name: "Bonk", address: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263", platform: "solana" },
    priceUsd: 0.0000019,
    priceChange24h: 1.67,
    priceChange7d: -10.67,
    marketCap: 167_070_000,
    volume24h: 18_990_000,
    liquidityUsd: 1_310_000,
    pools: [{ name: "Bonk / SOL", dex: "Orca", liquidityUsd: 186_025, priceUsd: 0.0000019, url: null }],
    safetyScore: 100,
    riskScore: 0,
    redFlags: [{ severity: "unknown", message: "Mint authority: not verified via available data." }],
    memo: null,
    sources: [
      { label: "CoinGecko", url: "https://www.coingecko.com/en/coins/bonk" },
      { label: "GeckoTerminal", url: "https://www.geckoterminal.com/solana/tokens/DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263" },
    ],
    mintAuthority: "not verified via available data",
    freezeAuthority: "not verified via available data",
    analyzedAt: new Date().toISOString(),
  };
}

const stubAnalyze = async () => stubAnalysis();

describe("classifyIntent", () => {
  it.each([
    ["hello", "greeting"],
    ["hi there", "greeting"],
    ["what is BONK worth?", "token_lookup"],
    ["tell me about SOL", "token_lookup"],
    ["DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263", "token_lookup"],
    ["text me the memo", "text_memo"],
    ["send me the report", "text_memo"],
    ["call me back at +1 555 010 1234", "callback"],
    ["take a voice note buy the dip", "voice_note"],
    ["can you repeat that?", "repeat"],
    ["what can you do?", "help"],
    ["goodbye", "goodbye"],
    ["blah blah frobnicate", "fallback"],
  ])("classifies %q as %s", (text, expected) => {
    expect(classifyIntent(text)).toBe(expected);
  });
});

describe("extractTokenQuery / extractPhoneNumber", () => {
  it("extracts a ticker from a natural question", () => {
    expect(extractTokenQuery("what is BONK worth?")).toBe("BONK");
    expect(extractTokenQuery("tell me about sol")).toBe("SOL");
  });
  it("prefers a bare mint address", () => {
    expect(extractTokenQuery("check DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263 please")).toBe(
      "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
    );
  });
  it("extracts a phone number from a callback request", () => {
    expect(extractPhoneNumber("call me back at +1 555 010 1234")).toContain("555");
    expect(extractPhoneNumber("no number here")).toBeNull();
  });
});

describe("handleTurn (rule-based engine, stubbed data)", () => {
  it("greets and offers help", async () => {
    const r = await handleTurn("hello", emptyContext(), stubAnalyze);
    expect(r.intent).toBe("greeting");
    expect(r.reply).toMatch(/Solana Token Hotline/);
    expect(r.endCall).toBe(false);
  });

  it("briefs a token with live-shaped data and real figures in the reply", async () => {
    const ctx = emptyContext();
    const r = await handleTurn("what is BONK worth?", ctx, stubAnalyze);
    expect(r.intent).toBe("token_lookup");
    expect(r.analysis?.token.symbol).toBe("bonk");
    expect(r.reply).toMatch(/Bonk/);
    expect(r.reply).toMatch(/167/); // market cap figure present
    expect(r.reply).toMatch(/safety score is 100/);
    expect(ctx.lastAnalysis?.token.symbol).toBe("bonk");
  });

  it("says a token is not found instead of inventing data", async () => {
    const notFound = async () => {
      throw Object.assign(new Error('No token found matching "ZZZNOTATOKEN123".'), { code: "NOT_FOUND" });
    };
    const r = await handleTurn("ZZZNOTATOKEN123", emptyContext(), notFound);
    expect(r.intent).toBe("token_lookup");
    expect(r.reply).toMatch(/could not find/i);
    expect(r.analysis).toBeUndefined();
  });

  it("refuses the memo before any token is briefed", async () => {
    const r = await handleTurn("text me the memo", emptyContext(), stubAnalyze);
    expect(r.intent).toBe("text_memo");
    expect(r.reply).toMatch(/do not have a memo/i);
    expect(r.actions.memoRequested).toBeUndefined();
  });

  it("sends the memo after a briefing", async () => {
    const ctx = emptyContext();
    await handleTurn("BONK", ctx, stubAnalyze);
    const r = await handleTurn("text me the memo", ctx, stubAnalyze);
    expect(r.actions.memoRequested).toBe(true);
    expect(r.reply).toMatch(/memo/i);
  });

  it("books a callback with a number, and asks for one without", async () => {
    const ctx = emptyContext();
    const withNumber = await handleTurn("call me back at +1 555 010 1234", ctx, stubAnalyze);
    expect(withNumber.intent).toBe("callback");
    expect(withNumber.actions.callbackNumber).toContain("555");
    const without = await handleTurn("call me back", emptyContext(), stubAnalyze);
    expect(without.reply).toMatch(/what number/i);
  });

  it("captures a voice note", async () => {
    const ctx = emptyContext();
    const r = await handleTurn("take a voice note: buy BONK if it dips below two dollars", ctx, stubAnalyze);
    expect(r.intent).toBe("voice_note");
    expect(r.actions.voiceNote).toMatch(/buy BONK/i);
  });

  it("repeats the last reply", async () => {
    const ctx = emptyContext();
    await handleTurn("BONK", ctx, stubAnalyze);
    // Simulate the caller having heard a reply: handleTurn stores lastReply? No — context
    // stores lastAnalysis; repeat uses ctx.lastReply which the transport sets. Set it here.
    ctx.lastReply = "Bonk is trading at $0.000002.";
    const r = await handleTurn("can you repeat that?", ctx, stubAnalyze);
    expect(r.intent).toBe("repeat");
    expect(r.reply).toMatch(/Bonk is trading/);
  });

  it("ends the call on goodbye", async () => {
    const r = await handleTurn("goodbye, thanks", emptyContext(), stubAnalyze);
    expect(r.intent).toBe("goodbye");
    expect(r.endCall).toBe(true);
  });

  it("falls back helpfully on nonsense", async () => {
    const r = await handleTurn("blah blah frobnicate", emptyContext(), stubAnalyze);
    expect(r.intent).toBe("fallback");
    expect(r.reply).toMatch(/say a ticker/i);
  });
});

describe("briefing and memo", () => {
  it("spoken briefing quotes real figures and says 'not available' for missing ones", () => {
    const a = stubAnalysis();
    const spoken = buildSpokenBriefing(a);
    expect(spoken).toMatch(/\$167/);
    expect(spoken).toMatch(/safety score is 100/);

    const missing = { ...a, priceUsd: null, marketCap: null, volume24h: null, liquidityUsd: null, pools: [], safetyScore: null, riskScore: null };
    const spokenMissing = buildSpokenBriefing(missing);
    expect(spokenMissing).toMatch(/not available/);
    expect(spokenMissing).not.toMatch(/\$167/);
  });

  it("memo cites sources and never invents a price", () => {
    const a = stubAnalysis();
    const memo = buildMemo(a);
    expect(memo).toMatch(/coingecko\.com\/en\/coins\/bonk/);
    expect(memo).toMatch(/167/);
  });
});
