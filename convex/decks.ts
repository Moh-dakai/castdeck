import { v } from "convex/values";
import {
  env,
  internalMutation,
  internalQuery,
  mutation,
  query,
} from "./_generated/server";
import { beatTypeValidator, pitchStyleValidator } from "./schema";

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

    return { deck, scenes, comments };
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
  },
  handler: async (ctx, args) => {
    await ctx.db.patch("decks", args.deckId, {
      status: args.status,
      statusMessage: args.statusMessage,
      scrapeSource: args.scrapeSource,
      heroImageUrl: args.heroImageUrl,
      scrapedExcerpt: args.scrapedExcerpt,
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
    const existingScenes = await ctx.db
      .query("scenes")
      .withIndex("by_deck_order", (q) => q.eq("deckId", args.deckId))
      .take(50);

    for (const oldScene of existingScenes) {
      await ctx.db.delete("scenes", oldScene._id);
    }

    for (let i = 0; i < args.scenes.length; i += 1) {
      const scene = args.scenes[i];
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
        captionStatus: "none",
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

export const createSampleDeck = mutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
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
      createdAt: now,
      updatedAt: now,
    });

    const sampleScenes = [
      {
        beatType: "hook" as const,
        title: "The 30-Second Hook",
        script:
          "What if your database, backend functions, and realtime UI updates were all one TypeScript layer? That is Convex — zero polling, zero cache invalidation bugs.",
        visualCue:
          "Split screen showing two browser tabs updating in lockstep with <50ms sync.",
        keyPoints: [
          "Reactive queries by default",
          "End-to-end TypeScript safety",
          "ACID transactional mutations",
        ],
        durationSec: 12,
      },
      {
        beatType: "problem" as const,
        title: "Why Teams Slow Down",
        script:
          "Modern AI apps stall when engineers spend half the sprint stitching together Postgres, Redis, WebSockets, and brittle cron workers just to stream live state.",
        visualCue:
          "Architecture diagram collapsing five infrastructure boxes into one Convex block.",
        keyPoints: [
          "No manual WebSocket plumbing",
          "No stale client caches",
          "Built-in scheduled workflows",
        ],
        durationSec: 13,
      },
      {
        beatType: "solution" as const,
        title: "TypeScript Functions as Your Backend",
        script:
          "Write queries, mutations, and actions in TypeScript right next to your React components. Every useQuery subscription automatically pushes updates the instant data changes.",
        visualCue:
          "Live code highlight of schema.ts and useQuery updating the CastDeck storyboard.",
        keyPoints: [
          "Schema + indexes in TypeScript",
          "Actions for external AI & partner APIs",
          "Built-in File Storage and Presence",
        ],
        durationSec: 14,
      },
      {
        beatType: "cta" as const,
        title: "Launch Today",
        script:
          "Run npm create convex@latest, connect your frontend in minutes, and ship a reactive product your users feel immediately.",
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
      await ctx.db.insert("scenes", {
        deckId,
        order: i,
        ...sampleScenes[i],
        presenterStatus: "idle",
        captionStatus: "none",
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

    await ctx.db.delete("decks", args.deckId);
  },
});
