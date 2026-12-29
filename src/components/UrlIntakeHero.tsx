import { useState } from "react";
import { Globe, Loader2, Sparkles, Wand2 } from "lucide-react";

type PitchStyle = "founder-launch" | "developer-demo" | "investor-hook";

const PERSONAS = [
  { name: "Alex Rivera", role: "Energetic Founder" },
  { name: "Maya Lin", role: "Technical Lead" },
  { name: "Jordan Cole", role: "Product Strategist" },
];

const QUICK_URLS = [
  { label: "convex.dev", url: "https://www.convex.dev" },
  { label: "firecrawl.dev", url: "https://firecrawl.dev" },
  { label: "buildbreak.sh", url: "https://buildbreak.sh" },
];

export function UrlIntakeHero({
  onGenerate,
  onLoadSample,
  isSubmitting,
  error,
}: {
  onGenerate: (params: {
    sourceUrl: string;
    pitchStyle: PitchStyle;
    presenterName: string;
    presenterPersona: string;
    sceneCount: number;
  }) => Promise<void>;
  onLoadSample: () => Promise<void>;
  isSubmitting: boolean;
  error: string | null;
}) {
  const [sourceUrl, setSourceUrl] = useState("https://www.convex.dev");
  const [pitchStyle, setPitchStyle] = useState<PitchStyle>("founder-launch");
  const [personaIndex, setPersonaIndex] = useState(0);
  const [sceneCount, setSceneCount] = useState(4);

  const selectedPersona = PERSONAS[personaIndex] ?? PERSONAS[0];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!sourceUrl.trim() || isSubmitting) return;
    void onGenerate({
      sourceUrl,
      pitchStyle,
      presenterName: selectedPersona.name,
      presenterPersona: selectedPersona.role,
      sceneCount,
    });
  };

  return (
    <div className="mx-auto max-w-3xl rounded-2xl border border-zinc-800 bg-gradient-to-b from-zinc-900/90 to-zinc-950 p-6 sm:p-8 shadow-2xl">
      <div className="inline-flex items-center gap-2 rounded-full border border-orange-500/30 bg-orange-500/10 px-3 py-1 text-xs font-medium text-orange-300">
        <Sparkles className="h-3.5 w-3.5" />
        URL-to-Presenter Pitch Studio
      </div>

      <h1 className="mt-4 text-2xl sm:text-3xl font-bold tracking-tight text-white">
        Turn any product URL into a collaborative AI presenter pitch deck.
      </h1>
      <p className="mt-2 text-sm text-zinc-400">
        Scrape product context with Firecrawl, structure scenes via Convex AI
        Gateway, generate talking presenter clips with Hedra, and sync live
        captions with AssemblyAI — all reactive in Convex.
      </p>

      <form onSubmit={handleSubmit} className="mt-6 space-y-4">
        <div>
          <label className="block text-xs font-medium uppercase tracking-wider text-zinc-400">
            Product or Landing Page URL
          </label>
          <div className="mt-2 flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Globe className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
              <input
                type="text"
                value={sourceUrl}
                onChange={(e) => setSourceUrl(e.target.value)}
                placeholder="https://your-product.com"
                className="w-full rounded-xl border border-zinc-700 bg-zinc-900 py-3 pl-10 pr-4 text-sm text-white placeholder-zinc-500 focus:border-orange-500 focus:outline-none focus:ring-1 focus:ring-orange-500"
              />
            </div>
            <button
              type="submit"
              disabled={isSubmitting || !sourceUrl.trim()}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-orange-500 px-5 py-3 text-sm font-semibold text-zinc-950 transition hover:bg-orange-400 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Building Deck...
                </>
              ) : (
                <>
                  <Wand2 className="h-4 w-4" />
                  Build Pitch Deck
                </>
              )}
            </button>
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-zinc-400">
            <span>Try:</span>
            {QUICK_URLS.map((preset) => (
              <button
                key={preset.url}
                type="button"
                onClick={() => setSourceUrl(preset.url)}
                className="rounded-md border border-zinc-800 bg-zinc-900 px-2 py-0.5 text-zinc-300 hover:border-zinc-700 hover:text-white"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
          <div>
            <label className="block text-xs font-medium text-zinc-400">
              Pitch Style
            </label>
            <select
              value={pitchStyle}
              onChange={(e) => setPitchStyle(e.target.value as PitchStyle)}
              className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-200 focus:border-orange-500 focus:outline-none"
            >
              <option value="founder-launch">Founder Launch</option>
              <option value="developer-demo">Developer Demo</option>
              <option value="investor-hook">Investor Hook</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-400">
              Presenter Persona
            </label>
            <select
              value={personaIndex}
              onChange={(e) => setPersonaIndex(Number(e.target.value))}
              className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-200 focus:border-orange-500 focus:outline-none"
            >
              {PERSONAS.map((p, idx) => (
                <option key={p.name} value={idx}>
                  {p.name} ({p.role})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-400">
              Scenes
            </label>
            <select
              value={sceneCount}
              onChange={(e) => setSceneCount(Number(e.target.value))}
              className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-200 focus:border-orange-500 focus:outline-none"
            >
              <option value={3}>3 scenes (~35s)</option>
              <option value={4}>4 scenes (~45s)</option>
              <option value={5}>5 scenes (~60s)</option>
            </select>
          </div>
        </div>

        {error && (
          <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-2.5 text-xs text-red-200">
            {error}
          </div>
        )}
      </form>

      <div className="mt-6 flex items-center justify-between border-t border-zinc-800/80 pt-4 text-xs text-zinc-400">
        <span>Want to explore the editor immediately without scraping?</span>
        <button
          type="button"
          onClick={() => void onLoadSample()}
          disabled={isSubmitting}
          className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 font-medium text-zinc-200 hover:border-zinc-600 hover:bg-zinc-800 disabled:opacity-50"
        >
          Load Instant Sample Deck
        </button>
      </div>
    </div>
  );
}
