/**
 * The agent brain — a provider-pluggable LLM layer with a local
 * rule-based engine as the default.
 *
 * Default (demo) mode needs NO API key: intent classification, token
 * extraction and the spoken briefing are all deterministic rules over
 * live CoinGecko / GeckoTerminal data. If OPENAI_API_KEY is set, the
 * optional `rephraseWithLLM` step in lib/llm.ts can reword the
 * briefing for natural phrasing — it never changes a figure, and the
 * rule-based reply is always the fallback.
 *
 * Hard rule (inherited from Long Tail Lens): every figure spoken comes
 * from the analysis data. Missing data is spoken as "not available".
 */

import {
  coinPageUrl,
  geckoTerminalTokenUrl,
  getCoin,
  getOnchainToken,
  getPriceHistory,
  getTokenByContract,
  searchToken,
  CoinGeckoError,
  type CoinMarketData,
} from "./coingecko";
import { computeScore, NOT_VERIFIED } from "./scoring";
import { fmtPct, fmtPrice, fmtUsd, speakPrice, speakUsd } from "./format";
import type {
  AgentIntent,
  AgentTurnResult,
  TokenAnalysis,
} from "./types";

/** Base58, no 0/O/I/l — Solana mint addresses are 32-44 chars. */
export const SOLANA_ADDRESS_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

/** A phone number as spoken/typed by a caller, e.g. +1 555 010 1234. */
const PHONE_RE = /(\+?\d[\d\s().-]{6,}\d)/;

/* ------------------------------------------------------------------ */
/* Intent classification (rule-based, deterministic, testable)        */
/* ------------------------------------------------------------------ */

export function classifyIntent(text: string): AgentIntent {
  const t = text.toLowerCase().trim();

  if (/^(hi|hello|hey|good (morning|afternoon|evening)|yo)\b/.test(t) || t === "hi" || t === "hello") {
    return "greeting";
  }
  if (/\b(bye|goodbye|good bye|that's all|that is all|hang up|end (the )?call|thanks,? (bye|goodbye))\b/.test(t)) {
    return "goodbye";
  }
  if (/\b(text|send|message|email|mail)\b.*\b(memo|report|summary|briefing|it|that)\b/.test(t) ||
      /\b(text|send|message|email) me\b/.test(t)) {
    return "text_memo";
  }
  if (/\b(call me back|callback|call back|ring me|phone me)\b/.test(t)) {
    return "callback";
  }
  if (/\b(voice note|take a note|leave a note|record (a |my )?note|note (this|that) down)\b/.test(t)) {
    return "voice_note";
  }
  if (/\b(repeat|say (that|it) again|could you repeat|one more time|pardon|sorry,? (what|say again))\b/.test(t)) {
    return "repeat";
  }
  if (/\b(help|what can you do|what do you do|options|menu|how (does|do) (this|it|you) work)\b/.test(t)) {
    return "help";
  }
  if (/\b(price|worth|check|look up|tell me about|how is|what is|what'?s|analyze|analyse|briefing|risk|token|coin)\b/.test(t) ||
      SOLANA_ADDRESS_RE.test(t.replace(/\s+/g, "")) ||
      /^[a-z0-9]{2,20}$/.test(t) ||
      /\b(sol|bonk|wif|jup|usdc|usdt|ray|orca|mew|popcat|bome)\b/.test(t)) {
    return "token_lookup";
  }
  return "fallback";
}

/** Pull a likely ticker / mint / name out of a caller utterance. */
export function extractTokenQuery(text: string): string | null {
  const cleaned = text
    .replace(/[?.,!]/g, " ")
    .replace(/\b(what is|what's|tell me about|check|look up|price of|how is|how's|analyze|analyse|the token|the coin|token|coin)\b/gi, " ")
    .trim();
  // A bare mint address wins over everything else.
  const address = cleaned.replace(/\s+/g, "").match(/[1-9A-HJ-NP-Za-km-z]{32,44}/);
  if (address) return address[0];
  const words = cleaned.split(/\s+/).filter(Boolean);
  // Prefer an all-caps / known-looking ticker token.
  const ticker = words.find((w) => /^[A-Za-z]{2,10}$/.test(w));
  if (ticker) return ticker.toUpperCase();
  if (words.length > 0 && words.length <= 3) return words.join(" ");
  return null;
}

export function extractPhoneNumber(text: string): string | null {
  const m = text.match(PHONE_RE);
  if (!m) return null;
  const digits = m[1].replace(/\D/g, "");
  if (digits.length < 7 || digits.length > 15) return null;
  return m[1].trim();
}

/* ------------------------------------------------------------------ */
/* Live token analysis (same data path as Long Tail Lens)              */
/* ------------------------------------------------------------------ */

export async function analyzeToken(input: string): Promise<TokenAnalysis> {
  const query = input.trim();
  if (!query) throw new Error("Provide a token ticker (e.g. BONK) or a Solana mint address.");

  let coin: CoinMarketData;
  let address: string | null = null;

  if (SOLANA_ADDRESS_RE.test(query)) {
    coin = await getTokenByContract(query);
    address = coin.platforms.solana ?? query;
  } else {
    const candidates = await searchToken(query);
    if (candidates.length === 0) {
      throw Object.assign(new Error(`No token found matching "${query}".`), { code: "NOT_FOUND" });
    }
    // Exact ticker matches first, then by market-cap rank.
    const exact = candidates.filter((c) => c.symbol.toLowerCase() === query.toLowerCase());
    const ranked = (exact.length > 0 ? exact : candidates).sort(
      (a, b) => (a.marketCapRank ?? 99999) - (b.marketCapRank ?? 99999),
    );
    coin = await getCoin(ranked[0].id);
    address = coin.platforms.solana ?? null;
  }

  let onchain = null;
  let history: { changePct: number | null } = { changePct: null };
  if (address) {
    try {
      onchain = await getOnchainToken(address);
    } catch {
      onchain = null; // Liquidity reads as unknown — never fatal.
    }
  }
  try {
    history = await getPriceHistory(coin.id, 7);
  } catch {
    history = { changePct: null };
  }

  const liquidityUsd = onchain?.totalReserveUsd ?? null;
  const poolCount = onchain?.pools.length ?? 0;
  const score = computeScore({
    priceUsd: coin.marketData.currentPriceUsd,
    priceChange24h: coin.marketData.priceChange24hPct,
    priceChange7d: history.changePct ?? coin.marketData.priceChange7dPct,
    marketCap: coin.marketData.marketCapUsd,
    volume24h: onchain?.volume24hUsd ?? coin.marketData.totalVolumeUsd,
    liquidityUsd,
    poolCount,
    mintAuthorityKnown: false,
    freezeAuthorityKnown: false,
  });

  const sources = [
    { label: "CoinGecko", url: coinPageUrl(coin.id) },
    ...(address ? [{ label: "GeckoTerminal", url: geckoTerminalTokenUrl(address) }] : []),
  ];

  const analysis: TokenAnalysis = {
    token: { id: coin.id, symbol: coin.symbol, name: coin.name, address, platform: "solana" },
    priceUsd: coin.marketData.currentPriceUsd,
    priceChange24h: coin.marketData.priceChange24hPct,
    priceChange7d: history.changePct ?? coin.marketData.priceChange7dPct,
    marketCap: coin.marketData.marketCapUsd,
    volume24h: onchain?.volume24hUsd ?? coin.marketData.totalVolumeUsd,
    liquidityUsd,
    pools: (onchain?.pools ?? []).map((p) => ({
      name: p.name, dex: p.dex, liquidityUsd: p.liquidityUsd, priceUsd: p.priceUsd, url: p.url,
    })),
    safetyScore: score.safetyScore,
    riskScore: score.riskScore,
    redFlags: score.redFlags,
    memo: null,
    sources,
    mintAuthority: NOT_VERIFIED,
    freezeAuthority: NOT_VERIFIED,
    analyzedAt: new Date().toISOString(),
  };
  analysis.memo = buildMemo(analysis);
  return analysis;
}

/* ------------------------------------------------------------------ */
/* Spoken briefing + written memo (figures only from the analysis)     */
/* ------------------------------------------------------------------ */

export function buildSpokenBriefing(a: TokenAnalysis): string {
  const name = a.token.name ?? a.token.symbol ?? "This token";
  const symbol = a.token.symbol ? `$${a.token.symbol.toUpperCase()}` : name;
  const parts: string[] = [];

  parts.push(
    `${name}, ${symbol}, is trading at ${speakPrice(a.priceUsd)}. ` +
      `Market cap ${speakUsd(a.marketCap)}, with ${speakUsd(a.volume24h)} traded in the last 24 hours.`,
  );

  const ch24 = fmtPct(a.priceChange24h);
  const ch7 = fmtPct(a.priceChange7d);
  if (ch24 && ch7) {
    parts.push(`The price moved ${ch24} in the last 24 hours, and ${ch7} over the last 7 days.`);
  } else if (ch24) {
    parts.push(`The price moved ${ch24} in the last 24 hours. The 7-day move was not reported.`);
  } else {
    parts.push(`No recent price-change data was reported, so momentum cannot be assessed.`);
  }

  if (a.liquidityUsd !== null) {
    parts.push(
      `On-chain liquidity is about ${speakUsd(a.liquidityUsd)} across ${a.pools.length} pool${a.pools.length === 1 ? "" : "s"}.`,
    );
  } else {
    parts.push(`No on-chain liquidity data was returned, so it is unknown how easily this token can be bought or sold.`);
  }

  if (a.safetyScore !== null && a.riskScore !== null) {
    const verdict =
      a.safetyScore >= 75 ? "relatively few warning signs in the available data"
      : a.safetyScore >= 50 ? "some caution warranted"
      : a.safetyScore >= 25 ? "multiple warning signs"
      : "severe warning signs";
    parts.push(
      `The safety score is ${a.safetyScore} out of 100, risk ${a.riskScore} out of 100 — ${verdict}. The score is computed only from the figures I just gave you.`,
    );
  } else {
    parts.push(`No safety score could be computed because too little data was returned. An unknown token is not the same as a safe one.`);
  }

  const topFlag =
    a.redFlags.find((f) => f.severity === "high") ??
    a.redFlags.find((f) => f.severity === "medium");
  if (topFlag) parts.push(`Main concern: ${topFlag.message}`);
  parts.push(`This is an automated summary of public market data, not financial advice.`);
  return parts.join(" ");
}

export function buildMemo(a: TokenAnalysis): string {
  const name = a.token.name ?? a.token.symbol ?? "This token";
  const symbol = a.token.symbol ? `$${a.token.symbol.toUpperCase()}` : name;
  const cg = a.sources.find((s) => s.label === "CoinGecko")?.url ?? "";
  const gt = a.sources.find((s) => s.label === "GeckoTerminal")?.url ?? "";
  const sentences: string[] = [];

  const price = fmtPrice(a.priceUsd);
  sentences.push(
    price
      ? `${name} (${symbol}) is trading at ${price} at the time of this analysis. (Source: ${cg})`
      : `${name} (${symbol}) was found, but no current price was returned by the data sources, so no price can be quoted here. (Source: ${cg})`,
  );

  const mcap = fmtUsd(a.marketCap);
  const vol = fmtUsd(a.volume24h);
  if (mcap && vol) sentences.push(`It has a market cap of ${mcap} with ${vol} traded in the last 24 hours. (Source: ${cg})`);
  else if (mcap) sentences.push(`It has a market cap of ${mcap}, but 24h trading volume was not reported. (Source: ${cg})`);
  else if (vol) sentences.push(`It traded ${vol} in the last 24 hours, but market cap was not reported. (Source: ${cg})`);
  else sentences.push(`Neither market cap nor 24h volume was reported, so the token's size and trading activity are unknown. (Source: ${cg})`);

  if (a.priceChange24h !== null && a.priceChange7d !== null) {
    sentences.push(`The price moved ${a.priceChange24h.toFixed(2)}% in the last 24h and ${a.priceChange7d.toFixed(2)}% over the last 7 days. (Source: ${cg})`);
  } else if (a.priceChange24h !== null) {
    sentences.push(`The price moved ${a.priceChange24h.toFixed(2)}% in the last 24h; the 7-day move was not reported. (Source: ${cg})`);
  } else {
    sentences.push(`No recent price-change data was reported, so momentum cannot be assessed. (Source: ${cg})`);
  }

  const liq = fmtUsd(a.liquidityUsd);
  if (liq && a.pools.length > 0) {
    const top = a.pools[0];
    const topDesc = top.dex ? `${top.name ?? "top pool"} on ${top.dex}` : (top.name ?? "the largest pool");
    sentences.push(`On-chain liquidity totals about ${liq}; the largest pool listed is ${topDesc}. (Source: ${gt})`);
  } else if (liq) {
    sentences.push(`On-chain liquidity totals about ${liq}, but no individual pool breakdown was returned. (Source: ${gt})`);
  } else {
    sentences.push(`No on-chain liquidity data was returned, so it is unknown how easily this token can be bought or sold. (Source: ${gt})`);
  }

  if (a.safetyScore !== null && a.riskScore !== null) {
    const verdict =
      a.safetyScore >= 75 ? "relatively few warning signs in the available data"
      : a.safetyScore >= 50 ? "some caution warranted"
      : a.safetyScore >= 25 ? "multiple warning signs"
      : "severe warning signs";
    sentences.push(`The safety score is ${a.safetyScore}/100 (risk score ${a.riskScore}/100), meaning ${verdict}. The score is computed only from the figures above.`);
  } else {
    sentences.push(`No safety score could be computed because too little data was returned — an unknown token is not the same as a safe one.`);
  }

  const topFlag = a.redFlags.find((f) => f.severity === "high") ?? a.redFlags.find((f) => f.severity === "medium");
  if (topFlag) sentences.push(`Main concern: ${topFlag.message}`);
  else if (a.redFlags.some((f) => f.severity === "unknown")) {
    sentences.push(`No high or medium risks were measured, but several facts are unverified — notably mint and freeze authority, which the available data sources do not report.`);
  } else sentences.push(`No high or medium risks were found in the available data.`);

  sentences.push(`This is an automated summary of public market data, not financial advice — verify the figures at the sources linked above before acting on them.`);
  return sentences.join("\n\n");
}

/* ------------------------------------------------------------------ */
/* Turn loop — one caller utterance in, one agent reply out            */
/* ------------------------------------------------------------------ */

export interface AgentContext {
  /** Last token analysis in this call (for "text me the memo"). */
  lastAnalysis: TokenAnalysis | null;
  /** Last spoken reply (for "repeat that"). */
  lastReply: string | null;
  /** Callback number captured earlier in the call, if any. */
  callbackNumber: string | null;
  /** Voice note captured earlier in the call, if any. */
  voiceNote: string | null;
}

export function emptyContext(): AgentContext {
  return { lastAnalysis: null, lastReply: null, callbackNumber: null, voiceNote: null };
}

export const GREETING =
  "Hello, this is the Solana Token Hotline. Tell me a token ticker or a Solana contract address — for example, say BONK — and I will give you a live due-diligence briefing: price, market cap, liquidity and a risk score. You can also ask me to text you the memo, call you back, or take a voice note.";

export const HELP =
  "Here is what I can do. Say a ticker like BONK, or a Solana contract address, and I will brief you on that token with live market data. Say text me the memo to get the written report. Say call me back, followed by your number, to book a callback. Say take a voice note to record a note. Or say goodbye to end the call.";

export async function handleTurn(
  utterance: string,
  ctx: AgentContext,
  analyze: (query: string) => Promise<TokenAnalysis> = analyzeToken,
): Promise<AgentTurnResult> {
  const intent = classifyIntent(utterance);
  const base = { actions: {} as AgentTurnResult["actions"], endCall: false };

  switch (intent) {
    case "greeting":
      return { ...base, intent, reply: GREETING };
    case "help":
      return { ...base, intent, reply: HELP };
    case "repeat": {
      if (ctx.lastReply) return { ...base, intent, reply: `Of course — ${ctx.lastReply}` };
      return { ...base, intent, reply: "I have nothing to repeat yet. Tell me a token ticker, for example BONK, and I will brief you on it." };
    }
    case "goodbye":
      return { ...base, intent, endCall: true, reply: "Thanks for calling the Solana Token Hotline. Do your own research — and let the agent do the boring part first. Goodbye." };
    case "text_memo": {
      if (!ctx.lastAnalysis) {
        return { ...base, intent, reply: "I do not have a memo for you yet — tell me a token first, for example BONK, and then ask me to text you the memo." };
      }
      const sym = ctx.lastAnalysis.token.symbol?.toUpperCase() ?? "the token";
      return {
        ...base, intent,
        reply: `Done — in the live phone version I would text the ${sym} memo to your caller number now. In this demo the memo is shown on screen below the transcript, with every figure linked to its source. Would you like a briefing on another token?`,
        actions: { memoRequested: true, tokenSymbol: sym },
      };
    }
    case "callback": {
      const number = extractPhoneNumber(utterance);
      if (number) {
        ctx.callbackNumber = number;
        return { ...base, intent, reply: `Booked — I will call you back at ${number}. Is there a token you would like briefed before you go?`, actions: { callbackNumber: number } };
      }
      return { ...base, intent, reply: "Happy to call you back. What number should I call? Say it slowly, for example plus one, five five five, zero one zero, one two three four." };
    }
    case "voice_note": {
      // The note itself is the rest of the utterance after the trigger phrase.
      const note = utterance.replace(/.*\b(take a note|leave a note|voice note|record (a |my )?note|note (this|that) down)\b[:\s]*/i, "").trim();
      if (note.length > 3) {
        ctx.voiceNote = note;
        return { ...base, intent, reply: `Noted: "${note}". I have saved that voice note to this call's log. Anything else?`, actions: { voiceNote: note } };
      }
      return { ...base, intent, reply: "Go ahead — what would you like me to note down? Say it after, take a voice note." };
    }
    case "token_lookup": {
      const query = extractTokenQuery(utterance);
      if (!query) {
        return { ...base, intent, reply: "I did not catch a token there. Say a ticker like BONK, or paste a Solana contract address." };
      }
      try {
        const analysis = await analyze(query);
        ctx.lastAnalysis = analysis;
        const briefing = buildSpokenBriefing(analysis);
        return {
          ...base, intent, analysis,
          reply: `${briefing} Want me to text you the written memo, or brief another token?`,
          actions: { tokenSymbol: analysis.token.symbol?.toUpperCase() ?? query.toUpperCase() },
        };
      } catch (e) {
        if ((e as { code?: string }).code === "NOT_FOUND" || (e instanceof CoinGeckoError && e.status === 404)) {
          return { ...base, intent, reply: `I could not find a token matching ${query}. Check the ticker or the contract address and try again — for example, BONK, or SOL.` };
        }
        return { ...base, intent, reply: `The market data source is unavailable right now, so I cannot brief ${query} at this moment. Please try again in a minute.` };
      }
    }
    case "fallback":
    default:
      return { ...base, intent, reply: "I am the Solana Token Hotline — I brief Solana tokens with live market data. Say a ticker like BONK, or say help to hear what I can do." };
  }
}
