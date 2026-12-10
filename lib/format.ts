/** Formatting helpers shared by the voice agent, the API and the UI. */

export function fmtUsd(value: number | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  if (value >= 1_000_000_000) return `$${(value / 1_000_000_000).toFixed(2)}B`;
  if (value >= 1_000_000) return `$${(value / 1_000_000).toFixed(2)}M`;
  if (value >= 1_000) return `$${(value / 1_000).toFixed(2)}K`;
  if (value >= 1) return `$${value.toFixed(2)}`;
  return `$${value.toFixed(6)}`;
}

export function fmtPrice(value: number | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  if (value >= 1) return `$${value.toLocaleString("en-US", { maximumFractionDigits: 4 })}`;
  return `$${value.toFixed(6)}`;
}

/** "not available" wording used whenever a figure is missing — never a guess. */
export function orNA(value: string | null | undefined): string {
  return value ?? "not available";
}

export function fmtPct(value: number | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  const sign = value > 0 ? "+" : "";
  return `${sign}${value.toFixed(2)}%`;
}

/** Short spoken form of a large USD figure, e.g. "$167 million". */
export function speakUsd(value: number | null | undefined): string {
  if (value === null || value === undefined) return "not available";
  if (value >= 1_000_000_000) return `$${(value / 1_000_000_000).toFixed(1)} billion`;
  if (value >= 1_000_000) return `$${(value / 1_000_000).toFixed(1)} million`;
  if (value >= 1_000) return `$${(value / 1_000).toFixed(1)} thousand`;
  if (value >= 1) return `$${value.toFixed(2)}`;
  return `$${value.toFixed(6)}`;
}

/** Spoken form of a price, e.g. "60 dollars 77 cents" is overkill — keep "$60.77". */
export function speakPrice(value: number | null | undefined): string {
  if (value === null || value === undefined) return "not available";
  if (value >= 1) return `$${value.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
  return `$${value.toFixed(6)}`;
}
