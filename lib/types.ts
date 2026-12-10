/**
 * Shared types for the Solana Token Hotline.
 * Every market-data field is optional/nullable by design: the agent must
 * never invent a figure, so missing values render as "not available".
 */

export interface PoolInfo {
  name?: string | null;
  dex?: string | null;
  liquidityUsd?: number | null;
  priceUsd?: number | null;
  url?: string | null;
}

export interface SourceLink {
  label?: string | null;
  url?: string | null;
}

export type SourceInfo = SourceLink;

export interface TokenInfo {
  id?: string | null;
  symbol?: string | null;
  name?: string | null;
  address?: string | null;
  platform?: string | null;
}

export type RiskSeverity = "high" | "medium" | "low" | "unknown";

export interface RiskFlag {
  severity: RiskSeverity;
  message: string;
  detail?: string | null;
}

export interface TokenAnalysis {
  token: TokenInfo;
  priceUsd: number | null;
  priceChange24h: number | null;
  priceChange7d: number | null;
  marketCap: number | null;
  volume24h: number | null;
  liquidityUsd: number | null;
  pools: PoolInfo[];
  safetyScore: number | null;
  riskScore: number | null;
  redFlags: RiskFlag[];
  memo: string | null;
  sources: SourceLink[];
  mintAuthority: string | null;
  freezeAuthority: string | null;
  analyzedAt: string;
}

export interface AnalyzeResponse {
  token?: TokenInfo | null;
  priceUsd?: number | null;
  priceChange24h?: number | null;
  priceChange7d?: number | null;
  marketCap?: number | null;
  volume24h?: number | null;
  liquidityUsd?: number | null;
  pools?: PoolInfo[] | null;
  riskScore?: number | null;
  safetyScore?: number | null;
  redFlags?: string[] | null;
  memo?: string | null;
  sources?: SourceInfo[] | null;
  mintAuthority?: string | null;
  freezeAuthority?: string | null;
  analyzedAt?: string | null;
  error?: string | null;
}

/** One turn of a call, as spoken/heard. */
export interface TranscriptTurn {
  id: string;
  at: string;
  speaker: "caller" | "agent";
  text: string;
  /** Intent the agent classified this caller turn as (caller turns only). */
  intent?: AgentIntent | null;
}

/** A logged call (phone or browser demo). */
export interface CallRecord {
  id: string;
  startedAt: string;
  endedAt?: string | null;
  channel: "phone" | "browser-demo";
  callerId?: string | null;
  turns: TranscriptTurn[];
  tokensDiscussed: string[];
  memoSent: boolean;
  callbackRequested: boolean;
  callbackNumber?: string | null;
  voiceNote?: string | null;
  status: "active" | "ended";
}

export type AgentIntent =
  | "greeting"
  | "token_lookup"
  | "text_memo"
  | "callback"
  | "voice_note"
  | "repeat"
  | "help"
  | "goodbye"
  | "fallback";

export interface AgentTurnResult {
  /** What the agent says out loud (plain text, TTS-friendly). */
  reply: string;
  intent: AgentIntent;
  /** Token analysis attached when the turn looked one up. */
  analysis?: TokenAnalysis | null;
  /** True when the call should end after this reply. */
  endCall: boolean;
  /** Structured side-effects the caller of the agent should record. */
  actions: {
    memoRequested?: boolean;
    callbackNumber?: string | null;
    voiceNote?: string | null;
    tokenSymbol?: string | null;
  };
}
