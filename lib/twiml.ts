/**
 * TwiML for Twilio Conversation Relay.
 *
 * When a caller dials the hotline number, Twilio requests the voice
 * webhook (GET /api/twiml, or the standalone relay server's /voice).
 * The response connects the call to a Conversation Relay session over
 * WebSocket, with the agent's greeting, voice and language configured.
 *
 * No Twilio credentials are needed to generate this XML — it is a
 * static document parameterised only by the public WebSocket URL.
 */

export interface TwimlOptions {
  /** Public wss:// URL of the Conversation Relay WebSocket server. */
  wsUrl: string;
  /** Voice used by Conversation Relay TTS. */
  voice?: string;
  /** BCP-47 language, e.g. en-US. */
  language?: string;
  /** Text-to-speech provider for Conversation Relay. */
  ttsProvider?: string;
  /** Greeting spoken when the call connects. */
  greeting?: string;
  /** Inbound greeting (what the agent says first). */
  welcomeGreeting?: string;
}

export const DEFAULT_GREETING =
  "Hello, this is the Solana Token Hotline. Tell me a token ticker or a Solana contract address, and I will give you a live due-diligence briefing.";

function esc(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function buildTwiml(opts: TwimlOptions): string {
  const voice = opts.voice ?? "Google.en-US-Chirp3-HD-Charon";
  const language = opts.language ?? "en-US";
  const ttsProvider = opts.ttsProvider ?? "Google";
  const greeting = opts.greeting ?? DEFAULT_GREETING;
  const welcome = opts.welcomeGreeting ?? greeting;
  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<Response>`,
    `  <Connect>`,
    `    <ConversationRelay url="${esc(opts.wsUrl)}"`,
    `      ttsProvider="${esc(ttsProvider)}" voice="${esc(voice)}" language="${esc(language)}"`,
    `      welcomeGreeting="${esc(welcome)}"`,
    `      interruptible="true" dtmfDetection="true" />`,
    `  </Connect>`,
    `  <Say>${esc(greeting)}</Say>`,
    `</Response>`,
    ``,
  ].join("\n");
}

/** The placeholder used when no public relay URL is configured (demo mode). */
export function demoWsUrl(origin: string): string {
  return `${origin.replace(/^http/, "ws")}/relay`;
}
