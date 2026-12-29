import { v } from "convex/values";
import {
  env,
  internalMutation,
  internalQuery,
  mutation,
  query,
} from "./_generated/server";
import { beatTypeValidator, pitchStyleValidator } from "./schema";
import {
  buildScriptTimedCaptions,
  estimateSpeechSeconds,
  trimScriptToSeconds,
  verifyScriptAgainstSource,
} from "./pipelineHelpers";

export const getPartnerStatus = query({
  args: {},
  handler: async () => {
    return {
      firecrawlConfigured: Boolean(env.FIRECRAWL_API_KEY),
      hedraConfigured: Boolean(env.HEDRA_API_KEY),
      assemblyaiConfigured: Boolean(env.ASSEMBLYAI_API_KEY),
    };
  },
});

export const listDecks = query({
  args: {},
  handler: async (ctx) => {
    return await ctx.db
      .query("decks")
      .withIndex("by_updatedAt")
      .order("desc")
      .take(30);
  },
});

export const getDeckWorkspace = query({
  args: { deckId: v.id("decks") },
  handler: async (ctx, args) => {
    const deck = await ctx.db.get("decks", args.deckId);
    if (!deck) {
      return null;
    }

    const rawScenes = await ctx.db
      .query("scenes")
      .withIndex("by_deck_order", (q) => q.eq("deckId", args.deckId))
      .order("asc")
      .take(50);

    const scenes = await Promise.all(
      rawScenes.map(async (scene) => ({
        ...scene,
        portraitUrl: scene.portraitStorageId
          ? await ctx.storage.getUrl(scene.portraitStorageId)
          : null,
        audioUrl: scene.audioStorageId
          ? await ctx.storage.getUrl(scene.audioStorageId)
          : null,
        videoUrl: scene.videoStorageId
          ? await ctx.storage.getUrl(scene.videoStorageId)
          : null,
      })),
    );

    const comments = await ctx.db
      .query("comments")
      .withIndex("by_deck", (q) => q.eq("deckId", args.deckId))
      .order("asc")
      .take(200);

    const reactions = await ctx.db
      .query("reactions")
      .withIndex("by_deck", (q) => q.eq("deckId", args.deckId))
      .order("asc")
      .take(200);

    return { deck, scenes, comments, reactions };
  },
});

export const createPendingDeck = internalMutation({
  args: {
    sourceUrl: v.string(),
    title: v.string(),
    pitchStyle: pitchStyleValidator,
    presenterName: v.string(),
    presenterPersona: v.string(),
    brandColor: v.string(),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    return await ctx.db.insert("decks", {
      title: args.title,
      sourceUrl: args.sourceUrl,
      tagline: "Extracting product story...",
      productSummary: "Scraping product context and structuring pitch scenes.",
      pitchStyle: args.pitchStyle,
      presenterName: args.presenterName,
      presenterPersona: args.presenterPersona,
      status: "scraping",
      statusMessage: "Scraping product URL...",
      brandColor: args.brandColor,
      targetDurationSec: 60,
      createdAt: now,
      updatedAt: now,
    });
  },
});

export const setDeckScrapeResult = internalMutation({
  args: {
    deckId: v.id("decks"),
    status: v.union(
      v.literal("scraping"),
      v.literal("scripting"),
      v.literal("ready"),
      v.literal("error"),
    ),
    statusMessage: v.optional(v.string()),
    scrapeSource: v.optional(
      v.union(v.literal("firecrawl"), v.literal("fallback")),
    ),
    heroImageUrl: v.optional(v.string()),
    scrapedExcerpt: v.optional(v.string()),
    fullScrapedText: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch("decks", args.deckId, {
      status: args.status,
      statusMessage: args.statusMessage,
      scrapeSource: args.scrapeSource,
      heroImageUrl: args.heroImageUrl,
      scrapedExcerpt: args.scrapedExcerpt,
      fullScrapedText: args.fullScrapedText,
      updatedAt: Date.now(),
    });
  },
});

export const finalizeDeckWithScenes = internalMutation({
  args: {
    deckId: v.id("decks"),
    title: v.string(),
    tagline: v.string(),
    productSummary: v.string(),
    aiSource: v.union(
      v.literal("convex-ai-gateway"),
      v.literal("deterministic-fallback"),
    ),
    aiModel: v.optional(v.string()),
    scenes: v.array(
      v.object({
        beatType: beatTypeValidator,
        title: v.string(),
        script: v.string(),
        visualCue: v.string(),
        keyPoints: v.array(v.string()),
        durationSec: v.number(),
      }),
    ),
  },
  handler: async (ctx, args) => {
    const deck = await ctx.db.get("decks", args.deckId);
    const sourceText =
      deck?.fullScrapedText || deck?.scrapedExcerpt || args.productSummary;

    const existingScenes = await ctx.db
      .query("scenes")
      .withIndex("by_deck_order", (q) => q.eq("deckId", args.deckId))
      .take(50);

    for (const oldScene of existingScenes) {
      await ctx.db.delete("scenes", oldScene._id);
    }

    for (let i = 0; i < args.scenes.length; i += 1) {
      const scene = args.scenes[i];
      const grounding = verifyScriptAgainstSource(scene.script, sourceText);
      const timed = buildScriptTimedCaptions(
        scene.script,
        scene.durationSec,
        deck?.presenterName,
      );
      await ctx.db.insert("scenes", {
        deckId: args.deckId,
        order: i,
        beatType: scene.beatType,
        title: scene.title,
        script: scene.script,
        visualCue: scene.visualCue,
        keyPoints: scene.keyPoints,
        durationSec: scene.durationSec,
        presenterStatus: "idle",
        captionStatus: "ready",
        captionSource: "script-timed",
        captionMessage: "Script-timed captions ready.",
        vttCaptions: timed.vtt,
        captions: timed.captions,
        groundingScore: grounding.score,
        groundingClaims: grounding.claims,
      });
    }

    await ctx.db.patch("decks", args.deckId, {
      title: args.title,
      tagline: args.tagline,
      productSummary: args.productSummary,
      aiSource: args.aiSource,
      aiModel: args.aiModel,
      status: "ready",
      statusMessage: "Storyboard ready for presenter generation",
      updatedAt: Date.now(),
    });
  },
});

export const setDeckError = internalMutation({
  args: {
    deckId: v.id("decks"),
    message: v.string(),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch("decks", args.deckId, {
      status: "error",
      statusMessage: args.message,
      updatedAt: Date.now(),
    });
  },
});

export const getDeckInternal = internalQuery({
  args: { deckId: v.id("decks") },
  handler: async (ctx, args) => {
    return await ctx.db.get("decks", args.deckId);
  },
});

export const updateDeckMeta = mutation({
  args: {
    deckId: v.id("decks"),
    title: v.string(),
    tagline: v.string(),
    presenterName: v.string(),
    presenterPersona: v.string(),
  },
  handler: async (ctx, args) => {
    const deck = await ctx.db.get("decks", args.deckId);
    if (!deck) {
      throw new Error("Deck not found");
    }
    await ctx.db.patch("decks", args.deckId, {
      title: args.title.trim() || deck.title,
      tagline: args.tagline.trim() || deck.tagline,
      presenterName: args.presenterName.trim() || deck.presenterName,
      presenterPersona: args.presenterPersona.trim() || deck.presenterPersona,
      updatedAt: Date.now(),
    });
  },
});

export const updateTargetDuration = mutation({
  args: {
    deckId: v.id("decks"),
    targetDurationSec: v.number(),
  },
  handler: async (ctx, args) => {
    const deck = await ctx.db.get("decks", args.deckId);
    if (!deck) {
      throw new Error("Deck not found");
    }
    const clamped = Math.max(20, Math.min(300, Math.round(args.targetDurationSec)));
    await ctx.db.patch("decks", args.deckId, {
      targetDurationSec: clamped,
      updatedAt: Date.now(),
    });
  },
});

export const fitDeckToBudget = mutation({
  args: {
    deckId: v.id("decks"),
    targetDurationSec: v.number(),
  },
  handler: async (ctx, args) => {
    const deck = await ctx.db.get("decks", args.deckId);
    if (!deck) {
      throw new Error("Deck not found");
    }
    const budgetSec = Math.max(20, Math.min(300, Math.round(args.targetDurationSec)));
    const scenes = await ctx.db
      .query("scenes")
      .withIndex("by_deck_order", (q) => q.eq("deckId", args.deckId))
      .order("asc")
      .take(50);

    if (scenes.length === 0) return;

    const perSceneBudget = Math.max(5, Math.floor(budgetSec / scenes.length));
    const sourceText =
      deck.fullScrapedText || deck.scrapedExcerpt || deck.productSummary;

    for (const scene of scenes) {
      const nextScript = trimScriptToSeconds(scene.script, perSceneBudget);
      const nextDuration = Math.min(
        perSceneBudget,
        Math.max(5, estimateSpeechSeconds(nextScript)),
      );
      const grounding = verifyScriptAgainstSource(nextScript, sourceText);
      const timed = buildScriptTimedCaptions(
        nextScript,
        nextDuration,
        deck.presenterName,
      );

      await ctx.db.patch("scenes", scene._id, {
        script: nextScript,
        durationSec: nextDuration,
        groundingScore: grounding.score,
        groundingClaims: grounding.claims,
        ...(scene.captionSource !== "assemblyai"
          ? {
              captionStatus: "ready" as const,
              captionSource: "script-timed" as const,
              vttCaptions: timed.vtt,
              captions: timed.captions,
            }
          : {}),
      });
    }

    await ctx.db.patch("decks", args.deckId, {
      targetDurationSec: budgetSec,
      updatedAt: Date.now(),
    });
  },
});

export const createSampleDeck = mutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const sampleSourceText = [
      "Convex is the reactive backend platform where the database, server functions, scheduling, file storage, and realtime sync are one TypeScript system.",
      "Every query subscription pushes updates automatically to connected clients with zero manual WebSocket plumbing or stale caches.",
      "Transactional ACID mutations and scheduled background actions keep workflows consistent.",
      "Teams get started with npm create convex@latest and npx convex dev in under two minutes.",
    ].join("\n");

    const deckId = await ctx.db.insert("decks", {
      title: "Convex Realtime Engine",
      sourceUrl: "https://www.convex.dev",
      tagline: "Ship reactive full-stack apps without boilerplate glue.",
      productSummary:
        "Convex replaces separate databases, caches, WebSocket servers, and background job queues with TypeScript functions that keep every client synced in realtime.",
      pitchStyle: "founder-launch",
      presenterName: "Alex Rivera",
      presenterPersona: "Energetic Founder",
      status: "ready",
      statusMessage: "Sample launch deck ready",
      scrapeSource: "fallback",
      aiSource: "deterministic-fallback",
      brandColor: "#f97316",
      scrapedExcerpt: sampleSourceText,
      fullScrapedText: sampleSourceText,
      targetDurationSec: 45,
      createdAt: now,
      updatedAt: now,
    });

    const sampleScenes = [
      {
        beatType: "hook" as const,
        title: "The 30-Second Hook",
        script:
          "What if your database, backend functions, and realtime sync were all one TypeScript system? Convex pushes live updates automatically with zero manual WebSocket plumbing.",
        visualCue:
          "Split screen showing two browser tabs updating in lockstep.",
        keyPoints: [
          "Reactive queries by default",
          "End-to-end TypeScript safety",
          "ACID transactional mutations",
        ],
        durationSec: 11,
      },
      {
        beatType: "problem" as const,
        title: "Why Teams Slow Down",
        script:
          "Modern apps stall when teams spend sprints stitching together separate databases, caches, WebSocket servers, and brittle job queues.",
        visualCue:
          "Architecture diagram collapsing five infrastructure boxes into one Convex block.",
        keyPoints: [
          "No manual WebSocket plumbing",
          "No stale client caches",
          "Built-in scheduled workflows",
        ],
        durationSec: 11,
      },
      {
        beatType: "solution" as const,
        title: "TypeScript Functions as Your Backend",
        script:
          "Write queries, mutations, and actions in TypeScript right next to your React components. Every query subscription pushes updates automatically with file storage and scheduling built in.",
        visualCue:
          "Live code highlight of schema.ts and useQuery updating CastDeck.",
        keyPoints: [
          "Schema + indexes in TypeScript",
          "Actions for external AI & partner APIs",
          "Built-in File Storage and Presence",
        ],
        durationSec: 13,
      },
      {
        beatType: "cta" as const,
        title: "Launch Today",
        script:
          "Run npm create convex@latest and npx convex dev in under two minutes to ship a reactive product your users feel immediately.",
        visualCue:
          "Terminal prompt running npm create convex@latest + live app preview card.",
        keyPoints: [
          "npx convex dev in under two minutes",
          "Full partner ecosystem ready",
          "Try CastDeck on any URL now",
        ],
        durationSec: 10,
      },
    ];

    for (let i = 0; i < sampleScenes.length; i += 1) {
      const s = sampleScenes[i];
      const grounding = verifyScriptAgainstSource(s.script, sampleSourceText);
      const timed = buildScriptTimedCaptions(
        s.script,
        s.durationSec,
        "Alex Rivera",
      );
      await ctx.db.insert("scenes", {
        deckId,
        order: i,
        ...s,
        presenterStatus: "ready",
        presenterMode: "preview",
        presenterMessage: "Studio Preview ready — click Play Pitch to rehearse.",
        captionStatus: "ready",
        captionSource: "script-timed",
        captionMessage: "Synced script captions ready.",
        vttCaptions: timed.vtt,
        captions: timed.captions,
        groundingScore: grounding.score,
        groundingClaims: grounding.claims,
      });
    }

    return deckId;
  },
});

export const deleteDeck = mutation({
  args: { deckId: v.id("decks") },
  handler: async (ctx, args) => {
    const scenes = await ctx.db
      .query("scenes")
      .withIndex("by_deck_order", (q) => q.eq("deckId", args.deckId))
      .take(50);

    for (const scene of scenes) {
      if (scene.portraitStorageId) {
        await ctx.storage.delete(scene.portraitStorageId);
      }
      if (scene.audioStorageId) {
        await ctx.storage.delete(scene.audioStorageId);
      }
      if (scene.videoStorageId) {
        await ctx.storage.delete(scene.videoStorageId);
      }
      await ctx.db.delete("scenes", scene._id);
    }

    const comments = await ctx.db
      .query("comments")
      .withIndex("by_deck", (q) => q.eq("deckId", args.deckId))
      .take(200);

    for (const comment of comments) {
      await ctx.db.delete("comments", comment._id);
    }

    const reactions = await ctx.db
      .query("reactions")
      .withIndex("by_deck", (q) => q.eq("deckId", args.deckId))
      .take(200);

    for (const reaction of reactions) {
      await ctx.db.delete("reactions", reaction._id);
    }

    await ctx.db.delete("decks", args.deckId);
  },
});
