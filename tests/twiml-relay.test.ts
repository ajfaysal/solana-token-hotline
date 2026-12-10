import { describe, expect, it } from "vitest";
import { buildTwiml, DEFAULT_GREETING } from "../lib/twiml";
import {
  createSession,
  handleRelayMessage,
  toOutboundMessages,
} from "../lib/relay";
import type { TokenAnalysis } from "../lib/types";

function stubAnalysis(): TokenAnalysis {
  return {
    token: { id: "bonk", symbol: "bonk", name: "Bonk", address: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263", platform: "solana" },
    priceUsd: 0.0000019,
    priceChange24h: 1.67,
    priceChange7d: -10.67,
    marketCap: 167_070_000,
    volume24h: 18_990_000,
    liquidityUsd: 1_310_000,
    pools: [{ name: "Bonk / SOL", dex: "Orca", liquidityUsd: 186_025, priceUsd: 0.0000019, url: null }],
    safetyScore: 100,
    riskScore: 0,
    redFlags: [],
    memo: null,
    sources: [{ label: "CoinGecko", url: "https://www.coingecko.com/en/coins/bonk" }],
    mintAuthority: "not verified via available data",
    freezeAuthority: "not verified via available data",
    analyzedAt: new Date().toISOString(),
  };
}
const stubAnalyze = async () => stubAnalysis();

describe("buildTwiml", () => {
  it("emits a valid Conversation Relay document with the WS URL", () => {
    const xml = buildTwiml({ wsUrl: "wss://example.com/relay" });
    expect(xml).toContain("<?xml");
    expect(xml).toContain("<Response>");
    expect(xml).toContain("<ConversationRelay");
    expect(xml).toContain('url="wss://example.com/relay"');
    expect(xml).toContain('interruptible="true"');
    expect(xml).toContain('dtmfDetection="true"');
    expect(xml).toContain(DEFAULT_GREETING.slice(0, 30));
  });

  it("escapes XML special chars in the greeting", () => {
    const xml = buildTwiml({ wsUrl: "wss://example.com/relay", greeting: 'A & B <test> "quoted"' });
    expect(xml).toContain("A &amp; B &lt;test&gt;");
    expect(xml).not.toContain("A & B <test>");
  });
});

describe("toOutboundMessages", () => {
  it("splits a reply into sentence chunks, last flagged", () => {
    const msgs = toOutboundMessages("Hello. How are you? Good.");
    expect(msgs.length).toBe(3);
    expect(msgs[2].last).toBe(true);
    expect(msgs[0].last).toBe(false);
    expect(msgs.every((m) => m.type === "text")).toBe(true);
  });
});

describe("Conversation Relay session (demo-mode transcript flow)", () => {
  it("setup greets, prompt briefs a token, goodbye ends the call", async () => {
    const session = createSession("CA123", "+15550101234", "+15550009999");

    const setupOut = await handleRelayMessage(session, { type: "setup", callSid: "CA123", from: "+15550101234", to: "+15550009999" }, stubAnalyze);
    expect(setupOut.length).toBeGreaterThan(0);
    expect(session.record.turns[0].speaker).toBe("agent");

    const promptOut = await handleRelayMessage(session, { type: "prompt", voicePrompt: "what is BONK worth?" }, stubAnalyze);
    expect(promptOut.length).toBeGreaterThan(0);
    expect(session.record.turns.some((t) => t.speaker === "caller" && t.text.includes("BONK"))).toBe(true);
    expect(session.record.tokensDiscussed).toContain("BONK");
    const agentTurns = session.record.turns.filter((t) => t.speaker === "agent");
    expect(agentTurns[agentTurns.length - 1].text).toMatch(/Bonk/);

    const memoOut = await handleRelayMessage(session, { type: "prompt", voicePrompt: "text me the memo" }, stubAnalyze);
    expect(memoOut.length).toBeGreaterThan(0);
    expect(session.record.memoSent).toBe(true);

    const byeOut = await handleRelayMessage(session, { type: "prompt", voicePrompt: "goodbye" }, stubAnalyze);
    expect(byeOut[byeOut.length - 1].type).toBe("end");
    expect(session.ended).toBe(true);
    expect(session.record.status).toBe("ended");
    expect(session.record.endedAt).not.toBeNull();
  });

  it("interrupt is recorded without breaking the session", async () => {
    const session = createSession("CA124");
    await handleRelayMessage(session, { type: "setup", callSid: "CA124" }, stubAnalyze);
    const out = await handleRelayMessage(session, { type: "interrupt", utteranceUntilInterrupt: "wait—" }, stubAnalyze);
    expect(out).toEqual([]);
    expect(session.interrupted).toBe(true);
    expect(session.ended).toBe(false);
  });

  it("DTMF 0 repeats the menu", async () => {
    const session = createSession("CA125");
    const out = await handleRelayMessage(session, { type: "dtmf", digits: "0" }, stubAnalyze);
    expect(out.length).toBeGreaterThan(0);
    expect(out.map((m) => (m.type === "text" ? m.token : "")).join(" ")).toMatch(/menu/i);
  });

  it("empty prompt produces no reply", async () => {
    const session = createSession("CA126");
    const out = await handleRelayMessage(session, { type: "prompt", voicePrompt: "   " }, stubAnalyze);
    expect(out).toEqual([]);
  });

  it("callback and voice note side-effects land on the call record", async () => {
    const session = createSession("CA127");
    await handleRelayMessage(session, { type: "prompt", voicePrompt: "call me back at +1 555 010 1234" }, stubAnalyze);
    expect(session.record.callbackRequested).toBe(true);
    expect(session.record.callbackNumber).toContain("555");
    await handleRelayMessage(session, { type: "prompt", voicePrompt: "take a voice note: check BONK again tomorrow" }, stubAnalyze);
    expect(session.record.voiceNote).toMatch(/check BONK/i);
  });
});
