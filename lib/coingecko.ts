/**
 * CoinGecko public REST client (+ GeckoTerminal for on-chain pools).
 *
 * - Base: https://api.coingecko.com/api/v3
 * - Optional key: env COINGECKO_API_KEY, sent as `x-cg-demo-api-key`
 *   only when set. Never hardcoded, never logged.
 * - Rate limits (HTTP 429) surface as a clear CoinGeckoError — the
 *   caller turns that into a 502 with a human-readable message.
 * - No prices are ever invented: a failed or missing field comes back
 *   as null / throws, it is never replaced with a guess.
 */

export class CoinGeckoError extends Error {
  status: number;
  retryAfterSeconds: number | null;

  constructor(message: string, status: number, retryAfterSeconds: number | null = null) {
    super(message);
    this.name = "CoinGeckoError";
    this.status = status;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

const COINGECKO_BASE = "https://api.coingecko.com/api/v3";
const GECKOTERMINAL_BASE = "https://api.geckoterminal.com/api/v2";

function apiKeyHeader(): Record<string, string> {
  const key = process.env.COINGECKO_API_KEY;
  return key ? { "x-cg-demo-api-key": key } : {};
}

async function fetchJson(url: string, source: string): Promise<unknown> {
  let res: Response;
  try {
    res = await fetch(url, {
      headers: { Accept: "application/json", ...apiKeyHeader() },
      // CoinGecko public API is slow sometimes; don't hang the route.
      signal: AbortSignal.timeout(15_000),
    });
  } catch (err) {
    throw new CoinGeckoError(
      `${source} is unreachable (${err instanceof Error ? err.message : "network error"}). Check your connection and try again.`,
      0,
    );
  }
  if (res.status === 429) {
    const retryAfter = res.headers.get("retry-after");
    throw new CoinGeckoError(
      "CoinGecko rate limit reached (HTTP 429). The free public API allows only a few calls per minute — please wait a minute and try again.",
      429,
      retryAfter ? Number(retryAfter) : null,
    );
  }
  if (!res.ok) {
    throw new CoinGeckoError(
      `${source} returned HTTP ${res.status}. The upstream API may be down.`,
      res.status,
    );
  }
  return res.json() as Promise<unknown>;
}

function num(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  // GeckoTerminal returns some money fields as numeric strings.
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function str(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

/* ------------------------------------------------------------------ */
/* Types for the raw upstream payloads (only the fields we use).       */
/* ------------------------------------------------------------------ */

export interface SearchCoin {
  id: string;
  name: string;
  symbol: string;
  marketCapRank?: number | null;
  thumb?: string | null;
}

export interface CoinMarketData {
  id: string;
  symbol: string;
  name: string;
  platforms: Record<string, string>;
  marketData: {
    currentPriceUsd: number | null;
    marketCapUsd: number | null;
    totalVolumeUsd: number | null;
    priceChange24hPct: number | null;
    priceChange7dPct: number | null;
  };
}

export interface OnchainPool {
  name: string | null;
  dex: string | null;
  liquidityUsd: number | null;
  priceUsd: number | null;
  url: string | null;
}

export interface OnchainToken {
  name: string | null;
  symbol: string | null;
  priceUsd: number | null;
  /** Sum of top-pool reserves in USD, if GeckoTerminal reports it. */
  totalReserveUsd: number | null;
  volume24hUsd: number | null;
  pools: OnchainPool[];
}

/* ------------------------------------------------------------------ */
/* CoinGecko                                                          */
/* ------------------------------------------------------------------ */

/** Search coins by name / ticker. Returns best matches first. */
export async function searchToken(query: string): Promise<SearchCoin[]> {
  const url = `${COINGECKO_BASE}/search?query=${encodeURIComponent(query)}`;
  const data = (await fetchJson(url, "CoinGecko")) as {
    coins?: Array<Record<string, unknown>>;
  };
  return (data.coins ?? []).map((c) => ({
    id: String(c.id ?? ""),
    name: String(c.name ?? ""),
    symbol: String(c.symbol ?? ""),
    marketCapRank: num(c.market_cap_rank),
    thumb: str(c.thumb),
  })).filter((c) => c.id !== "");
}

/** Fetch a coin by id (market data, platforms, no tickers/community). */
export async function getCoin(id: string): Promise<CoinMarketData> {
  const url =
    `${COINGECKO_BASE}/coins/${encodeURIComponent(id)}` +
    `?localization=false&tickers=false&market_data=true` +
    `&community_data=false&developer_data=false&sparkline=false`;
  const data = (await fetchJson(url, "CoinGecko")) as Record<string, unknown>;
  return parseCoin(data);
}

/** Fetch a Solana token by contract (mint) address. */
export async function getTokenByContract(address: string): Promise<CoinMarketData> {
  const url =
    `${COINGECKO_BASE}/coins/solana/contract/${encodeURIComponent(address)}` +
    `?localization=false&tickers=false&market_data=true` +
    `&community_data=false&developer_data=false&sparkline=false`;
  const data = (await fetchJson(url, "CoinGecko")) as Record<string, unknown>;
  return parseCoin(data);
}

function parseCoin(data: Record<string, unknown>): CoinMarketData & { tokenAddress(): string | null } {
  const md = (data.market_data ?? {}) as Record<string, unknown>;
  const currentPrice = md.current_price as Record<string, unknown> | undefined;
  const marketCap = md.market_cap as Record<string, unknown> | undefined;
  const totalVolume = md.total_volume as Record<string, unknown> | undefined;
  const platforms = (data.platforms ?? {}) as Record<string, unknown>;
  const cleanPlatforms: Record<string, string> = {};
  for (const [k, v] of Object.entries(platforms)) {
    if (typeof v === "string") cleanPlatforms[k] = v;
  }
  return {
    id: str(data.id) ?? "",
    symbol: str(data.symbol) ?? "",
    name: str(data.name) ?? "",
    platforms: cleanPlatforms,
    marketData: {
      currentPriceUsd: num(currentPrice?.usd),
      marketCapUsd: num(marketCap?.usd),
      totalVolumeUsd: num(totalVolume?.usd),
      priceChange24hPct: num(md.price_change_percentage_24h),
      priceChange7dPct: num(md.price_change_percentage_7d),
    },
    tokenAddress() {
      return cleanPlatforms.solana ?? null;
    },
  };
}

/** 7-day price history; returns [{t, price}] plus the computed 7d change. */
export async function getPriceHistory(
  id: string,
  days = 7,
): Promise<{ prices: Array<{ t: number; price: number }>; changePct: number | null }> {
  const url =
    `${COINGECKO_BASE}/coins/${encodeURIComponent(id)}/market_chart` +
    `?vs_currency=usd&days=${days}`;
  const data = (await fetchJson(url, "CoinGecko")) as {
    prices?: Array<[number, number]>;
  };
  const prices = (data.prices ?? [])
    .filter((p) => Array.isArray(p) && p.length === 2)
    .map(([t, price]) => ({ t, price }));
  let changePct: number | null = null;
  if (prices.length >= 2) {
    const first = prices[0].price;
    const last = prices[prices.length - 1].price;
    if (first > 0) changePct = ((last - first) / first) * 100;
  }
  return { prices, changePct };
}

/* ------------------------------------------------------------------ */
/* GeckoTerminal (on-chain pools / liquidity for a Solana mint)        */
/* ------------------------------------------------------------------ */

export async function getOnchainToken(address: string): Promise<OnchainToken> {
  const url =
    `${GECKOTERMINAL_BASE}/networks/solana/tokens/${encodeURIComponent(address)}` +
    `?include=top_pools`;
  const data = (await fetchJson(url, "GeckoTerminal")) as {
    data?: { attributes?: Record<string, unknown> };
    included?: Array<{
      type?: string;
      attributes?: Record<string, unknown>;
      relationships?: { dex?: { data?: { id?: string } } };
    }>;
  };
  const attrs = data.data?.attributes ?? {};
  const pools: OnchainPool[] = (data.included ?? [])
    .filter((item) => item.type === "pool")
    .map((item) => {
      const a = item.attributes ?? {};
      const dexId = item.relationships?.dex?.data?.id;
      const poolAddress = str(a.address);
      return {
        name: str(a.name),
        dex: dexId ? String(dexId) : null,
        liquidityUsd: num(a.reserve_in_usd),
        priceUsd: num(a.base_token_price_usd),
        url: poolAddress
          ? `https://www.geckoterminal.com/solana/pools/${poolAddress}`
          : null,
      };
    })
    .sort((a, b) => (b.liquidityUsd ?? 0) - (a.liquidityUsd ?? 0))
    .slice(0, 10);

  const totalReserve = num(attrs.total_reserve_in_usd);
  const volumeUsd = attrs.volume_usd as { h24?: unknown } | undefined;
  const pooledReserve = pools.reduce((sum, p) => sum + (p.liquidityUsd ?? 0), 0);
  return {
    name: str(attrs.name),
    symbol: str(attrs.symbol),
    priceUsd: num(attrs.price_usd),
    totalReserveUsd: totalReserve ?? (pooledReserve > 0 ? pooledReserve : null),
    volume24hUsd: num(volumeUsd?.h24),
    pools,
  };
}

/** CoinGecko coin page URL for citations. */
export function coinPageUrl(id: string): string {
  return `https://www.coingecko.com/en/coins/${encodeURIComponent(id)}`;
}

/** GeckoTerminal token page URL for citations. */
export function geckoTerminalTokenUrl(address: string): string {
  return `https://www.geckoterminal.com/solana/tokens/${encodeURIComponent(address)}`;
}
