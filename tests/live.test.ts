/**
 * Live tests — hit the real public CoinGecko / GeckoTerminal APIs.
 * Figures are recorded in docs/TEST_RESULTS.md with timestamps; they
 * will differ on every run, so assertions check shape and sanity,
 * not exact prices.
 */
import { describe, expect, it } from "vitest";
import { analyzeToken } from "../lib/agent";

describe("live token lookup (public CoinGecko, no key)", () => {
  it("SOL resolves with a sane price and market cap", async () => {
    const a = await analyzeToken("SOL");
    expect(a.token.symbol?.toLowerCase()).toBe("sol");
    expect(a.priceUsd).not.toBeNull();
    expect(a.priceUsd!).toBeGreaterThan(1);
    expect(a.marketCap).not.toBeNull();
    expect(a.marketCap!).toBeGreaterThan(1_000_000_000);
    expect(a.safetyScore).not.toBeNull();
    expect(a.memo).toMatch(/Solana/);
  }, 60_000);

  it("BONK resolves with liquidity and pools", async () => {
    const a = await analyzeToken("BONK");
    expect(a.token.symbol?.toLowerCase()).toBe("bonk");
    expect(a.priceUsd).not.toBeNull();
    expect(a.priceUsd!).toBeGreaterThan(0);
    expect(a.priceUsd!).toBeLessThan(0.01);
    expect(a.marketCap).not.toBeNull();
    expect(a.marketCap!).toBeGreaterThan(10_000_000);
    expect(a.liquidityUsd).not.toBeNull();
    expect(a.pools.length).toBeGreaterThan(0);
    expect(a.sources.some((s) => s.label === "CoinGecko")).toBe(true);
  }, 60_000);

  it("a Solana mint address resolves to the same token as its ticker", async () => {
    const a = await analyzeToken("DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263");
    expect(a.token.symbol?.toLowerCase()).toBe("bonk");
    expect(a.priceUsd).not.toBeNull();
  }, 60_000);

  it("an unknown token fails with NOT_FOUND, not invented data", async () => {
    await expect(analyzeToken("ZZZNOTATOKEN123")).rejects.toMatchObject({ code: "NOT_FOUND" });
  }, 60_000);
});
