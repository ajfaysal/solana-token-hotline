/**
 * Risk scoring — computed ONLY from real data returned by the APIs.
 *
 * `safetyScore`: 0-100, 100 = safest (task spec). The API also exposes
 * `riskScore = 100 - safetyScore` because the frontend gauge was built
 * as 0 = safer / 100 = riskier.
 *
 * Rules (all thresholds documented, no hidden magic):
 *  - Start at 100. Each warning deducts points; the score floors at 0.
 *  - Liquidity < $10k  -> high risk (-45); $10k-$100k -> medium (-25);
 *    $100k-$1M -> low (-10).
 *  - Thin 24h volume (< $10k) -> medium (-15); < $100k -> low (-5).
 *  - Price drops: 24h < -50% -> high (-20); -20%..-50% -> medium (-12);
 *    -10%..-20% -> low (-5). 7d < -50% -> high (-15); -30%..-50% -> -8.
 *  - Micro-cap (< $1M market cap) -> low (-5).
 *  - No pools found on-chain -> medium (-10).
 *  - Missing data -> an "unknown" flag (never a fabricated value) and a
 *    small deduction, so "unknown" reads as less safe than verified-safe
 *    but is never presented as a measured risk.
 *  - Mint / freeze authority: CoinGecko and GeckoTerminal do not return
 *    these, so they are reported as "not verified via available data"
 *    with an "unknown" flag and NO score deduction — absence of data
 *    is not evidence of risk.
 *  - If there is no usable data at all (no price, no liquidity, no
 *    volume, no pools), the score is null, not 0: "we don't know" is
 *    not the same as "this is maximally risky".
 */

import type { RiskFlag } from "./types";

export interface ScoreInputs {
  priceUsd: number | null;
  priceChange24h: number | null;
  priceChange7d: number | null;
  marketCap: number | null;
  volume24h: number | null;
  liquidityUsd: number | null;
  poolCount: number;
  /** True only when an upstream source actually reported mint authority. */
  mintAuthorityKnown: boolean;
  mintAuthorityRenounced?: boolean | null;
  freezeAuthorityKnown: boolean;
  freezeAuthorityRenounced?: boolean | null;
}

export interface ScoreResult {
  /** 0-100, 100 = safest. Null when nothing usable was returned. */
  safetyScore: number | null;
  /** 0-100, higher = riskier. `100 - safetyScore` when scored. */
  riskScore: number | null;
  redFlags: RiskFlag[];
}

export const NOT_VERIFIED = "not verified via available data";

export function computeScore(input: ScoreInputs): ScoreResult {
  const flags: RiskFlag[] = [];
  let score = 100;

  const hasAnything =
    input.priceUsd !== null ||
    input.liquidityUsd !== null ||
    input.volume24h !== null ||
    input.marketCap !== null ||
    input.poolCount > 0;

  /* Liquidity (the single biggest long-tail risk factor). */
  if (input.liquidityUsd === null) {
    flags.push({
      severity: "unknown",
      message: "Liquidity is unknown — no pool reserve data was returned.",
    });
    score -= 15;
  } else if (input.liquidityUsd < 10_000) {
    flags.push({
      severity: "high",
      message: `Very low liquidity ($${Math.round(input.liquidityUsd).toLocaleString("en-US")}) — under $10k. Exits may be hard and prices can swing violently.`,
    });
    score -= 45;
  } else if (input.liquidityUsd < 100_000) {
    flags.push({
      severity: "medium",
      message: `Thin liquidity ($${Math.round(input.liquidityUsd).toLocaleString("en-US")}) — between $10k and $100k.`,
    });
    score -= 25;
  } else if (input.liquidityUsd < 1_000_000) {
    flags.push({
      severity: "low",
      message: `Modest liquidity ($${Math.round(input.liquidityUsd).toLocaleString("en-US")}) — under $1M.`,
    });
    score -= 10;
  }

  /* 24h volume. */
  if (input.volume24h === null) {
    flags.push({
      severity: "unknown",
      message: "24h trading volume is unknown — no volume data was returned.",
    });
    score -= 10;
  } else if (input.volume24h < 10_000) {
    flags.push({
      severity: "medium",
      message: `Very thin 24h volume ($${Math.round(input.volume24h).toLocaleString("en-US")}) — under $10k. Little real trading is happening.`,
    });
    score -= 15;
  } else if (input.volume24h < 100_000) {
    flags.push({
      severity: "low",
      message: `Low 24h volume ($${Math.round(input.volume24h).toLocaleString("en-US")}) — under $100k.`,
    });
    score -= 5;
  }

  /* Price drops. */
  const ch24 = input.priceChange24h;
  if (ch24 === null) {
    flags.push({
      severity: "unknown",
      message: "24h price change is unknown — no price history was returned.",
    });
    score -= 5;
  } else if (ch24 < -50) {
    flags.push({
      severity: "high",
      message: `Price crashed ${ch24.toFixed(1)}% in the last 24h.`,
    });
    score -= 20;
  } else if (ch24 < -20) {
    flags.push({
      severity: "medium",
      message: `Price fell ${ch24.toFixed(1)}% in the last 24h.`,
    });
    score -= 12;
  } else if (ch24 < -10) {
    flags.push({
      severity: "low",
      message: `Price fell ${ch24.toFixed(1)}% in the last 24h.`,
    });
    score -= 5;
  }

  const ch7 = input.priceChange7d;
  if (ch7 !== null) {
    if (ch7 < -50) {
      flags.push({
        severity: "high",
        message: `Price is down ${ch7.toFixed(1)}% over the last 7 days.`,
      });
      score -= 15;
    } else if (ch7 < -30) {
      flags.push({
        severity: "medium",
        message: `Price is down ${ch7.toFixed(1)}% over the last 7 days.`,
      });
      score -= 8;
    }
  }

  /* Market cap. */
  if (input.marketCap === null) {
    flags.push({
      severity: "unknown",
      message: "Market cap is unknown — no market-cap data was returned.",
    });
    score -= 5;
  } else if (input.marketCap < 1_000_000) {
    flags.push({
      severity: "low",
      message: `Micro-cap ($${Math.round(input.marketCap).toLocaleString("en-US")}) — under $1M. Small caps are far more volatile.`,
    });
    score -= 5;
  }

  /* Pools. */
  if (input.poolCount === 0) {
    flags.push({
      severity: "medium",
      message: "No liquidity pools were found for this token on GeckoTerminal.",
    });
    score -= 10;
  }

  /* Mint / freeze authority — only ever reported when a source returns it. */
  if (!input.mintAuthorityKnown) {
    flags.push({
      severity: "unknown",
      message: `Mint authority: ${NOT_VERIFIED}. The token contract could still allow new supply to be minted — verify on-chain before trusting this token.`,
    });
  } else if (input.mintAuthorityRenounced === false) {
    flags.push({
      severity: "high",
      message: "Mint authority is still active — new tokens can be created.",
    });
    score -= 20;
  }
  if (!input.freezeAuthorityKnown) {
    flags.push({
      severity: "unknown",
      message: `Freeze authority: ${NOT_VERIFIED}. The token contract could still allow transfers to be frozen — verify on-chain before trusting this token.`,
    });
  } else if (input.freezeAuthorityRenounced === false) {
    flags.push({
      severity: "high",
      message: "Freeze authority is still active — transfers can be frozen.",
    });
    score -= 20;
  }

  if (!hasAnything) {
    return { safetyScore: null, riskScore: null, redFlags: flags };
  }
  const safetyScore = Math.max(0, Math.min(100, Math.round(score)));
  return { safetyScore, riskScore: 100 - safetyScore, redFlags: flags };
}
