import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Solana Token Hotline — Voice AI Agent",
  description:
    "Call the hotline, say a Solana token ticker, and get a live due-diligence briefing over the phone: price, market cap, liquidity and a risk score. Twilio Voice AI Hackathon, Track 1.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-ink-950 font-sans text-slate-200 antialiased">
        <div className="flex min-h-screen flex-col">
          <header className="border-b border-ink-700/60 bg-ink-900/80 backdrop-blur">
            <div className="mx-auto flex w-full max-w-7xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
              <div className="flex items-center gap-3">
                <div
                  aria-hidden
                  className="flex h-9 w-9 items-center justify-center rounded-lg bg-hotline font-mono text-lg font-bold text-white"
                >
                  ☎
                </div>
                <div>
                  <p className="text-base font-bold leading-tight tracking-tight text-white sm:text-lg">
                    Solana Token Hotline
                  </p>
                  <p className="text-xs leading-tight text-slate-400">
                    Voice AI agent — live Solana due diligence, over the phone
                  </p>
                </div>
              </div>
              <span className="hidden rounded-full border border-ink-600 bg-ink-800 px-3 py-1 text-xs font-medium text-slate-300 sm:inline-block">
                Twilio Voice AI Hackathon · Track 1
              </span>
            </div>
          </header>

          <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
            {children}
          </main>

          <footer className="border-t border-ink-700/60 bg-ink-900/60">
            <div className="mx-auto flex w-full max-w-7xl flex-col gap-1 px-4 py-4 text-xs text-slate-400 sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <p>
                Solana Token Hotline — Twilio Voice AI Hackathon, Track 1. Not
                financial advice.
              </p>
              <p>
                Data by{" "}
                <a
                  href="https://www.coingecko.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-accent underline-offset-2 hover:underline"
                >
                  CoinGecko
                </a>{" "}
                &amp;{" "}
                <a
                  href="https://www.geckoterminal.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-accent underline-offset-2 hover:underline"
                >
                  GeckoTerminal
                </a>
              </p>
            </div>
          </footer>
        </div>
      </body>
    </html>
  );
}
