/**
 * Standalone Twilio Conversation Relay server.
 *
 * Run:  npm run relay        (tsx server/relay.ts, port RELAY_PORT or 8080)
 *
 * Endpoints:
 *   GET  /voice    — TwiML <Connect><ConversationRelay> for the hotline number
 *   GET  /health   — { status, mode, wsUrl }
 *   WS   /relay    — Conversation Relay WebSocket (Twilio connects here)
 *
 * Twilio credentials are ONLY read from env vars (TWILIO_ACCOUNT_SID,
 * TWILIO_AUTH_TOKEN, TWILIO_PHONE_NUMBER) and are never required for
 * this server to run: TwiML generation and the relay loop need no
 * Twilio API calls at all. The credentials exist so a future step
 * (sending the memo by SMS via the Twilio API) can use them — that
 * step is not wired up and needs no account today.
 *
 * Demo mode: without a Twilio number this server still runs, still
 * serves TwiML, and still speaks the full agent loop to any WebSocket
 * client that sends Conversation Relay messages (see tests/).
 */

import http from "node:http";
import { WebSocketServer, type WebSocket } from "ws";
import { buildTwiml } from "../lib/twiml";
import { createSession, handleRelayMessage, type RelayInbound, type RelaySession } from "../lib/relay";
import { recordCall } from "../lib/callLog";

const PORT = Number(process.env.RELAY_PORT ?? 8080);
const HOST = process.env.RELAY_HOST ?? "0.0.0.0";
const PUBLIC_URL = process.env.RELAY_PUBLIC_URL ?? `http://localhost:${PORT}`;
const WS_URL = process.env.RELAY_WS_URL ?? PUBLIC_URL.replace(/^http/, "ws") + "/relay";
const TWILIO_CONFIGURED = Boolean(
  process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_PHONE_NUMBER,
);

const server = http.createServer((req, res) => {
  const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);
  if (url.pathname === "/voice" && req.method === "GET") {
    res.writeHead(200, { "Content-Type": "text/xml" });
    res.end(buildTwiml({ wsUrl: WS_URL }));
    return;
  }
  if (url.pathname === "/health" && req.method === "GET") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({
      status: "ok",
      mode: TWILIO_CONFIGURED ? "twilio-configured" : "demo",
      wsUrl: WS_URL,
      twilioNumber: process.env.TWILIO_PHONE_NUMBER ? "(configured)" : null,
      note: TWILIO_CONFIGURED
        ? "Twilio credentials present in env (never logged)."
        : "Demo mode: no Twilio credentials — point a Twilio trial number's voice webhook at /voice to go live.",
    }));
    return;
  }
  res.writeHead(404, { "Content-Type": "application/json" });
  res.end(JSON.stringify({ error: "Not found. Endpoints: GET /voice, GET /health, WS /relay." }));
});

const wss = new WebSocketServer({ server, path: "/relay" });

wss.on("connection", (ws: WebSocket) => {
  let session: RelaySession | null = null;
  console.log("[relay] WebSocket client connected");

  ws.on("message", async (raw: Buffer) => {
    let msg: RelayInbound;
    try {
      msg = JSON.parse(raw.toString()) as RelayInbound;
    } catch {
      ws.send(JSON.stringify({ type: "text", token: "Sorry, I could not understand that message.", last: true }));
      return;
    }
    if (msg.type === "setup") {
      session = createSession(msg.callSid, msg.from, msg.to);
      recordCall(session.record);
      console.log(`[relay] call setup ${msg.callSid} from ${msg.from ?? "unknown"} to ${msg.to ?? "unknown"}`);
    }
    if (!session) {
      session = createSession(`demo-${Date.now()}`, null, null);
      recordCall(session.record);
    }
    try {
      const outbound = await handleRelayMessage(session, msg);
      for (const out of outbound) ws.send(JSON.stringify(out));
      if (session.ended) {
        console.log(`[relay] call ended ${session.callSid} (${session.record.turns.length} turns)`);
      }
    } catch (err) {
      console.error("[relay] turn error:", err);
      ws.send(JSON.stringify({ type: "text", token: "Sorry — the market data source is unavailable right now. Please try again in a moment.", last: true }));
    }
  });

  ws.on("close", () => {
    if (session && session.record.status === "active") {
      session.record.status = "ended";
      session.record.endedAt = new Date().toISOString();
    }
    console.log("[relay] WebSocket client disconnected");
  });
});

server.listen(PORT, HOST, () => {
  console.log(`Solana Token Hotline relay server listening on http://${HOST}:${PORT}`);
  console.log(`  TwiML voice webhook: ${PUBLIC_URL}/voice`);
  console.log(`  Conversation Relay WS: ${WS_URL}`);
  console.log(`  Mode: ${TWILIO_CONFIGURED ? "twilio-configured" : "demo (no Twilio credentials — see README)"}`);
});
