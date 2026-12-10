/**
 * Optional LLM phrasing layer (provider-pluggable, never required).
 *
 * If OPENAI_API_KEY is set, `rephraseBriefing` asks the model to reword
 * the rule-based briefing for natural speech. The model is given the
 * exact figures and told to change none of them; if the call fails, or
 * the key is absent, the caller uses the rule-based text unchanged.
 * No key is ever committed — it comes from the environment only.
 */

export async function rephraseBriefing(briefing: string): Promise<string | null> {
  const key = process.env.OPENAI_API_KEY;
  if (!key) return null;
  try {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        temperature: 0.3,
        messages: [
          {
            role: "system",
            content:
              "You are a phone voice agent. Reword the briefing below into natural spoken English for a phone call. " +
              "Do NOT change, round, add or remove any number, price, percentage, score or token name. " +
              "Keep every figure exactly as written. Keep it under 900 characters.",
          },
          { role: "user", content: briefing },
        ],
      }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = data.choices?.[0]?.message?.content?.trim();
    return text && text.length > 0 ? text : null;
  } catch {
    return null;
  }
}

/** True when an LLM key is configured (informational only). */
export function llmConfigured(): boolean {
  return Boolean(process.env.OPENAI_API_KEY);
}
