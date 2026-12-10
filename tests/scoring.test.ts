import { describe, expect, it } from "vitest";
import { computeScore, type ScoreInputs } from "../lib/scoring";

function base(over: Partial<ScoreInputs> = {}): ScoreInputs {
  return {
    priceUsd: 1,
    priceChange24h: 1,
    priceChange7d: 2,
    marketCap: 500_000_000,
    volume24h: 5_000_000,
    liquidityUsd: 5_000_000,
    poolCount: 3,
    mintAuthorityKnown: false,
    freezeAuthorityKnown: false,
    ...over,
  };
}

describe("computeScore", () => {
  it("scores a healthy liquid token near 100 (only unknown mint/freeze flags)", () => {
    const r = computeScore(base());
    expect(r.safetyScore).toBe(100);
    expect(r.riskScore).toBe(0);
    expect(r.redFlags.some((f) => f.severity === "high")).toBe(false);
  });

  it("heavily penalises very low liquidity (< $10k)", () => {
    const r = computeScore(base({ liquidityUsd: 5_000 }));
    expect(r.safetyScore).toBeLessThanOrEqual(55);
    expect(r.redFlags.some((f) => f.severity === "high" && f.message.includes("Very low liquidity"))).toBe(true);
  });

  it("penalises a 24h crash below -50%", () => {
    const r = computeScore(base({ priceChange24h: -60 }));
    expect(r.safetyScore).toBeLessThanOrEqual(80);
    expect(r.redFlags.some((f) => f.message.includes("crashed"))).toBe(true);
  });

  it("penalises thin 24h volume and micro-cap", () => {
    const r = computeScore(base({ volume24h: 5_000, marketCap: 500_000 }));
    expect(r.safetyScore).toBeLessThan(100);
    expect(r.redFlags.some((f) => f.message.includes("thin 24h volume"))).toBe(true);
    expect(r.redFlags.some((f) => f.message.includes("Micro-cap"))).toBe(true);
  });

  it("returns null scores when no usable data exists", () => {
    const r = computeScore(base({
      priceUsd: null, priceChange24h: null, priceChange7d: null,
      marketCap: null, volume24h: null, liquidityUsd: null, poolCount: 0,
    }));
    expect(r.safetyScore).toBeNull();
    expect(r.riskScore).toBeNull();
  });

  it("never deducts for mint/freeze authority when unverified", () => {
    // Same inputs, authority known+renounced vs unknown: unknown must not score lower
    // than a verified-renounced token. Unknown only adds flags, no deduction.
    const unknown = computeScore(base());
    const verified = computeScore(base({ mintAuthorityKnown: true, mintAuthorityRenounced: true, freezeAuthorityKnown: true, freezeAuthorityRenounced: true }));
    expect(unknown.safetyScore).toBe(verified.safetyScore);
  });

  it("floors the score at 0", () => {
    const r = computeScore(base({
      liquidityUsd: 100, volume24h: 100, priceChange24h: -90,
      priceChange7d: -90, marketCap: 100, poolCount: 0,
    }));
    expect(r.safetyScore).toBeGreaterThanOrEqual(0);
  });
});
