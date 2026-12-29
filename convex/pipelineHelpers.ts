export type BeatType = "hook" | "problem" | "solution" | "proof" | "cta";
export type PitchStyle = "founder-launch" | "developer-demo" | "investor-hook";

export interface DraftScene {
  beatType: BeatType;
  title: string;
  script: string;
  visualCue: string;
  keyPoints: string[];
  durationSec: number;
}

export interface DraftDeck {
  title: string;
  tagline: string;
  productSummary: string;
  scenes: DraftScene[];
}

export interface CaptionSegment {
  startMs: number;
  endMs: number;
  speaker?: string;
  text: string;
}

export function normalizeAndValidateUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  const hasScheme = /^[a-zA-Z][a-zA-Z\d+\-.]*:\/\//.test(trimmed);
  const withProtocol = hasScheme ? trimmed : `https://${trimmed}`;
  const parsed = new URL(withProtocol);
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("Only http and https URLs are supported");
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "0.0.0.0" ||
    host === "::1" ||
    host.endsWith(".local") ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
    /^169\.254\./.test(host)
  ) {
    throw new Error("Private or local network URLs cannot be scraped");
  }
  return parsed.toString();
}

export function htmlToReadableText(html: string): {
  title: string;
  description: string;
  ogImage?: string;
  markdown: string;
} {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const descMatch =
    html.match(
      /<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["'][^>]*>/i,
    ) ||
    html.match(
      /<meta[^>]+content=["']([^"']+)["'][^>]+name=["']description["'][^>]*>/i,
    );
  const ogImageMatch =
    html.match(
      /<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["'][^>]*>/i,
    ) ||
    html.match(
      /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["'][^>]*>/i,
    );

  const cleaned = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<\/(h1|h2|h3|p|li|div|section)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  return {
    title: decodeHtmlEntities(titleMatch?.[1]?.trim() ?? ""),
    description: decodeHtmlEntities(descMatch?.[1]?.trim() ?? ""),
    ogImage: ogImageMatch?.[1]?.trim(),
    markdown: cleaned.slice(0, 12000),
  };
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

export function extractJsonObject(raw: string): unknown {
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : raw.trim();
  const firstBrace = candidate.indexOf("{");
  const lastBrace = candidate.lastIndexOf("}");
  if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
    throw new Error("Model output did not contain a JSON object");
  }
  return JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
}

export function sanitizeDraftDeck(
  parsed: unknown,
  fallback: DraftDeck,
): DraftDeck {
  if (!parsed || typeof parsed !== "object") {
    return fallback;
  }
  const obj = parsed as Record<string, unknown>;
  const title =
    typeof obj.title === "string" && obj.title.trim()
      ? obj.title.trim().slice(0, 80)
      : fallback.title;
  const tagline =
    typeof obj.tagline === "string" && obj.tagline.trim()
      ? obj.tagline.trim().slice(0, 160)
      : fallback.tagline;
  const productSummary =
    typeof obj.productSummary === "string" && obj.productSummary.trim()
      ? obj.productSummary.trim().slice(0, 500)
      : fallback.productSummary;

  const validBeats: BeatType[] = ["hook", "problem", "solution", "proof", "cta"];
  const rawScenes = Array.isArray(obj.scenes) ? obj.scenes : [];
  const scenes: DraftScene[] = rawScenes
    .slice(0, 6)
    .map((item, index) => {
      const s = (item && typeof item === "object" ? item : {}) as Record<
        string,
        unknown
      >;
      const beatCandidate =
        typeof s.beatType === "string" &&
        validBeats.includes(s.beatType as BeatType)
          ? (s.beatType as BeatType)
          : validBeats[Math.min(index, validBeats.length - 1)];
      const keyPoints = Array.isArray(s.keyPoints)
        ? s.keyPoints
            .filter((kp): kp is string => typeof kp === "string" && Boolean(kp.trim()))
            .map((kp) => kp.trim().slice(0, 100))
            .slice(0, 4)
        : [];
      const durationRaw =
        typeof s.durationSec === "number" && Number.isFinite(s.durationSec)
          ? s.durationSec
          : 12;

      return {
        beatType: beatCandidate,
        title:
          typeof s.title === "string" && s.title.trim()
            ? s.title.trim().slice(0, 80)
            : `Scene ${index + 1}`,
        script:
          typeof s.script === "string" && s.script.trim()
            ? s.script.trim().slice(0, 800)
            : fallback.scenes[index]?.script ?? tagline,
        visualCue:
          typeof s.visualCue === "string" && s.visualCue.trim()
            ? s.visualCue.trim().slice(0, 240)
            : "Product interface highlight with animated presenter.",
        keyPoints:
          keyPoints.length > 0
            ? keyPoints
            : fallback.scenes[index]?.keyPoints ?? [tagline],
        durationSec: Math.max(6, Math.min(45, Math.round(durationRaw))),
      };
    });

  return {
    title,
    tagline,
    productSummary,
    scenes: scenes.length >= 2 ? scenes : fallback.scenes,
  };
}

export function buildDeterministicPitchFromScrape(params: {
  url: string;
  pageTitle: string;
  description: string;
  markdown: string;
  pitchStyle: PitchStyle;
  sceneCount: number;
}): DraftDeck {
  const host = new URL(params.url).hostname.replace(/^www\./, "");
  const cleanTitle =
    params.pageTitle.split(/[|\-–—]/)[0]?.trim() || host;

  const lines = params.markdown
    .split(/\r?\n/)
    .map((line) => line.replace(/^#+\s*/, "").replace(/[*_`[\]]/g, "").trim())
    .filter((line) => line.length >= 28 && line.length <= 260);

  const headings = params.markdown
    .split(/\r?\n/)
    .filter((line) => /^#{1,3}\s+/.test(line))
    .map((line) => line.replace(/^#+\s*/, "").replace(/[*_`[\]]/g, "").trim())
    .filter((line) => line.length >= 4 && line.length <= 80);

  const lead =
    params.description ||
    lines[0] ||
    `${cleanTitle} helps teams move faster with a focused modern workflow.`;
  const secondFact =
    lines[1] ||
    `Built to eliminate manual busywork and surface live results from ${host}.`;
  const thirdFact =
    lines[2] ||
    `${cleanTitle} unifies setup, automation, and collaboration in a single workspace.`;

  const styleTone =
    params.pitchStyle === "developer-demo"
      ? "hands-on developer workflow"
      : params.pitchStyle === "investor-hook"
        ? "high-leverage market shift"
        : "fast-paced product launch";

  const baseScenes: DraftScene[] = [
    {
      beatType: "hook",
      title: `Meet ${cleanTitle}`,
      script: `${cleanTitle} is built for a ${styleTone}: ${lead}`,
      visualCue: `Hero product reveal from ${host} with bold headline overlay.`,
      keyPoints: [
        headings[0] || `${cleanTitle} overview`,
        `Source: ${host}`,
        "Instant onboarding flow",
      ],
      durationSec: 11,
    },
    {
      beatType: "problem",
      title: "The Bottleneck Today",
      script: `Teams evaluating ${cleanTitle} are tired of fragmented tools and slow feedback loops. ${secondFact}`,
      visualCue:
        "Before/after comparison highlighting friction removed by the product.",
      keyPoints: [
        headings[1] || "Eliminates manual handoffs",
        "Removes fragmented tooling",
        "Cuts time to first outcome",
      ],
      durationSec: 12,
    },
    {
      beatType: "solution",
      title: `How ${cleanTitle} Works`,
      script: `With ${cleanTitle}, your team goes straight from input to live output. ${thirdFact}`,
      visualCue: "Live product walkthrough highlighting core workflow steps.",
      keyPoints: [
        headings[2] || "End-to-end automated pipeline",
        "Realtime state & collaboration",
        "Built for fast iteration",
      ],
      durationSec: 13,
    },
    {
      beatType: "proof",
      title: "Built for Real Workloads",
      script: `${cleanTitle} turns complex steps into repeatable execution so teams ship faster with confidence.`,
      visualCue: "Metrics strip and customer proof cards animating into view.",
      keyPoints: [
        headings[3] || "Production-ready architecture",
        "Shareable outputs in one click",
        "Measurable speed gains",
      ],
      durationSec: 11,
    },
    {
      beatType: "cta",
      title: `Try ${cleanTitle} Now`,
      script: `Visit ${host} today to see ${cleanTitle} in action and launch your first workflow in minutes.`,
      visualCue: `Closing call-to-action card pointing to ${params.url}.`,
      keyPoints: [
        `Explore ${host}`,
        "Start in minutes",
        "Share with your team",
      ],
      durationSec: 10,
    },
  ];

  const count = Math.max(3, Math.min(5, params.sceneCount));
  const selected =
    count === 4
      ? [baseScenes[0], baseScenes[1], baseScenes[2], baseScenes[4]]
      : count === 3
        ? [baseScenes[0], baseScenes[2], baseScenes[4]]
        : baseScenes;

  return {
    title: cleanTitle.slice(0, 60),
    tagline: lead.slice(0, 140),
    productSummary: `${lead} ${secondFact}`.slice(0, 360),
    scenes: selected,
  };
}

export function buildScriptTimedCaptions(
  script: string,
  durationSec: number,
  speaker?: string,
): { captions: CaptionSegment[]; vtt: string } {
  const sentences = script
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const chunks = sentences.length > 0 ? sentences : [script.trim() || "..."];
  const totalWords = chunks.reduce(
    (sum, chunk) => sum + Math.max(1, chunk.split(/\s+/).length),
    0,
  );
  const totalMs = Math.max(4000, durationSec * 1000);

  let cursorMs = 0;
  const captions: CaptionSegment[] = chunks.map((text, idx) => {
    const words = Math.max(1, text.split(/\s+/).length);
    const sliceMs =
      idx === chunks.length - 1
        ? totalMs - cursorMs
        : Math.max(1200, Math.round((words / totalWords) * totalMs));
    const startMs = cursorMs;
    const endMs = Math.min(totalMs, cursorMs + sliceMs);
    cursorMs = endMs;
    return { startMs, endMs, speaker, text };
  });

  return {
    captions,
    vtt: segmentsToVtt(captions),
  };
}

export function segmentsToVtt(segments: CaptionSegment[]): string {
  const lines = ["WEBVTT", ""];
  segments.forEach((seg, index) => {
    lines.push(String(index + 1));
    lines.push(`${formatVttTime(seg.startMs)} --> ${formatVttTime(seg.endMs)}`);
    lines.push(seg.speaker ? `<v ${seg.speaker}>${seg.text}` : seg.text);
    lines.push("");
  });
  return lines.join("\n");
}

function formatVttTime(ms: number): string {
  const clamped = Math.max(0, Math.floor(ms));
  const hours = Math.floor(clamped / 3600000);
  const minutes = Math.floor((clamped % 3600000) / 60000);
  const seconds = Math.floor((clamped % 60000) / 1000);
  const millis = clamped % 1000;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}.${String(millis).padStart(3, "0")}`;
}

export interface GroundingClaim {
  sentence: string;
  verified: boolean;
  matchedQuote?: string;
  reason: string;
}

export interface GroundingReport {
  score: number;
  claims: GroundingClaim[];
}

const STOPWORDS = new Set([
  "that",
  "this",
  "with",
  "from",
  "your",
  "into",
  "have",
  "will",
  "they",
  "their",
  "what",
  "when",
  "where",
  "which",
  "about",
  "more",
  "than",
  "then",
  "just",
  "only",
  "also",
  "been",
  "were",
  "make",
  "made",
  "helps",
  "team",
  "teams",
  "today",
  "build",
  "built",
]);

function extractSignificantTokens(text: string): string[] {
  return (text.toLowerCase().match(/[a-z0-9]{4,}/g) ?? []).filter(
    (tok) => !STOPWORDS.has(tok),
  );
}

function extractMetrics(text: string): string[] {
  return (
    text.match(/[$€£]?\d+(?:[.,]\d+)?%?(?:x|ms|s|m|k|b)?/gi) ?? []
  ).map((m) => m.toLowerCase());
}

export function verifyScriptAgainstSource(
  script: string,
  sourceText: string,
): GroundingReport {
  const sentences = script
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (sentences.length === 0) {
    return { score: 0, claims: [] };
  }

  const normalizedSource = sourceText.toLowerCase();
  const sourceSnippets = sourceText
    .split(/\r?\n|(?<=[.!?])\s+/)
    .map((line) => line.replace(/^#+\s*/, "").trim())
    .filter((line) => line.length >= 16);

  const claims: GroundingClaim[] = sentences.map((sentence) => {
    const metrics = extractMetrics(sentence);
    const missingMetric = metrics.find(
      (metric) => !normalizedSource.includes(metric),
    );
    if (missingMetric) {
      return {
        sentence,
        verified: false,
        reason: `Metric "${missingMetric}" not found in scraped page`,
      };
    }

    const tokens = extractSignificantTokens(sentence);
    if (tokens.length === 0) {
      return {
        sentence,
        verified: true,
        reason: "Conversational transition",
      };
    }

    let bestQuote: string | undefined;
    let bestHits = 0;

    for (const snippet of sourceSnippets) {
      const lowerSnippet = snippet.toLowerCase();
      let hits = 0;
      for (const tok of tokens) {
        if (lowerSnippet.includes(tok)) {
          hits += 1;
        }
      }
      if (hits > bestHits) {
        bestHits = hits;
        bestQuote = snippet.slice(0, 140);
      }
    }

    const globalHits = tokens.filter((t) => normalizedSource.includes(t)).length;
    const ratio = globalHits / tokens.length;

    if (bestHits >= 2 || ratio >= 0.4) {
      return {
        sentence,
        verified: true,
        matchedQuote: bestQuote,
        reason:
          bestHits >= 2
            ? "Backed by scraped source snippet"
            : "Terms match scraped product context",
      };
    }

    return {
      sentence,
      verified: false,
      reason: "Claim has low overlap with scraped source text",
    };
  });

  const verifiedCount = claims.filter((c) => c.verified).length;
  const score = Math.round((verifiedCount / claims.length) * 100);
  return { score, claims };
}

export function estimateSpeechSeconds(script: string): number {
  const words = script.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(5, Math.round((words / 145) * 60));
}

export function trimScriptToSeconds(script: string, maxSec: number): string {
  const maxWords = Math.max(8, Math.floor((maxSec / 60) * 145));
  const sentences = script
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (sentences.length === 0) return script;

  const kept: string[] = [];
  let wordsUsed = 0;
  for (const sentence of sentences) {
    const count = sentence.split(/\s+/).filter(Boolean).length;
    if (kept.length === 0 || wordsUsed + count <= maxWords) {
      kept.push(sentence);
      wordsUsed += count;
    } else {
      break;
    }
  }

  const joined = kept.join(" ");
  const joinedWords = joined.split(/\s+/).filter(Boolean);
  if (joinedWords.length <= maxWords) {
    return joined;
  }
  return `${joinedWords.slice(0, maxWords).join(" ").replace(/[,;:-]+$/, "")}.`;
}

