import { useState } from "react";
import { CheckCircle2, Info, Sparkles, X } from "lucide-react";

export interface PartnerStatus {
  firecrawlConfigured: boolean;
  hedraConfigured: boolean;
  assemblyaiConfigured: boolean;
}

export function PartnerStatusBar({
  status,
  aiSource,
  aiModel,
}: {
  status: PartnerStatus | undefined;
  aiSource?: "convex-ai-gateway" | "deterministic-fallback";
  aiModel?: string;
}) {
  const [open, setOpen] = useState(false);

  const badges = [
    {
      name: "Convex",
      live: true,
      detail: "Realtime DB, Storage & Presence",
    },
    {
      name: "Firecrawl",
      live: Boolean(status?.firecrawlConfigured),
      detail: status?.firecrawlConfigured
        ? "Live URL scrape"
        : "HTML fetch fallback",
    },
    {
      name: "Hedra",
      live: Boolean(status?.hedraConfigured),
      detail: status?.hedraConfigured ? "Live AI video" : "Studio preview mode",
    },
    {
      name: "AssemblyAI",
      live: Boolean(status?.assemblyaiConfigured),
      detail: status?.assemblyaiConfigured
        ? "Live speech captions"
        : "Script-timed captions",
    },
  ];

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex items-center gap-2 rounded-full border border-zinc-800 bg-zinc-900/80 px-3 py-1.5 text-xs text-zinc-300 transition hover:border-zinc-700 hover:bg-zinc-900"
      >
        <Sparkles className="h-3.5 w-3.5 text-orange-400" />
        <span className="hidden sm:inline font-medium text-zinc-200">
          Stack:
        </span>
        <div className="flex items-center gap-1.5">
          {badges.map((b) => (
            <span
              key={b.name}
              className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[11px] font-medium ${
                b.live
                  ? "bg-emerald-500/15 text-emerald-300"
                  : "bg-amber-500/15 text-amber-300"
              }`}
              title={`${b.name}: ${b.detail}`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  b.live ? "bg-emerald-400" : "bg-amber-400"
                }`}
              />
              {b.name}
            </span>
          ))}
        </div>
        <Info className="h-3.5 w-3.5 text-zinc-500" />
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-zinc-800 bg-zinc-950 p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-lg font-semibold text-zinc-100">
                  Partner Pipeline Readiness
                </h2>
                <p className="mt-1 text-xs text-zinc-400">
                  CastDeck runs cleanly in Studio Preview mode out of the box
                  and upgrades each stage automatically when partner keys are
                  set in Convex env.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-2.5">
              {badges.map((b) => (
                <div
                  key={b.name}
                  className="flex items-center justify-between rounded-xl border border-zinc-800/80 bg-zinc-900/50 px-3.5 py-2.5"
                >
                  <div>
                    <div className="text-sm font-medium text-zinc-100">
                      {b.name}
                    </div>
                    <div className="text-xs text-zinc-400">{b.detail}</div>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                      b.live
                        ? "bg-emerald-500/15 text-emerald-300"
                        : "bg-amber-500/15 text-amber-300"
                    }`}
                  >
                    <CheckCircle2 className="h-3 w-3" />
                    {b.live ? "Live API" : "Fallback / Preview"}
                  </span>
                </div>
              ))}

              {aiSource && (
                <div className="rounded-xl border border-zinc-800/80 bg-zinc-900/50 px-3.5 py-2.5 text-xs text-zinc-300">
                  <span className="font-medium text-zinc-100">
                    Active Deck Script Engine:{" "}
                  </span>
                  {aiSource === "convex-ai-gateway"
                    ? `Convex AI Gateway (${aiModel ?? "openai/gpt-4o-mini"})`
                    : "Deterministic Scrape-to-Pitch Builder (link a paid Convex project for AI Gateway)"}
                </div>
              )}
            </div>

            <div className="mt-4 rounded-xl border border-zinc-800 bg-zinc-900 p-3 text-xs text-zinc-300">
              <div className="font-medium text-zinc-200">
                Enable live partner APIs via Convex CLI:
              </div>
              <pre className="mt-2 overflow-x-auto font-mono text-[11px] text-orange-300">
{`npx convex env set FIRECRAWL_API_KEY "fc-..."
npx convex env set HEDRA_API_KEY "..."
npx convex env set ASSEMBLYAI_API_KEY "..."`}
              </pre>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
