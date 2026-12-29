import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export const beatTypeValidator = v.union(
  v.literal("hook"),
  v.literal("problem"),
  v.literal("solution"),
  v.literal("proof"),
  v.literal("cta"),
);

export const pitchStyleValidator = v.union(
  v.literal("founder-launch"),
  v.literal("developer-demo"),
  v.literal("investor-hook"),
);

export const captionSegmentValidator = v.object({
  startMs: v.number(),
  endMs: v.number(),
  speaker: v.optional(v.string()),
  text: v.string(),
});

export const groundingClaimValidator = v.object({
  sentence: v.string(),
  verified: v.boolean(),
  matchedQuote: v.optional(v.string()),
  reason: v.string(),
});

export const reactionKindValidator = v.union(
  v.literal("fire"),
  v.literal("question"),
  v.literal("proof"),
);

export default defineSchema({
  decks: defineTable({
    title: v.string(),
    sourceUrl: v.string(),
    tagline: v.string(),
    productSummary: v.string(),
    pitchStyle: pitchStyleValidator,
    presenterName: v.string(),
    presenterPersona: v.string(),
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
    aiSource: v.optional(
      v.union(
        v.literal("convex-ai-gateway"),
        v.literal("deterministic-fallback"),
      ),
    ),
    aiModel: v.optional(v.string()),
    brandColor: v.string(),
    heroImageUrl: v.optional(v.string()),
    scrapedExcerpt: v.optional(v.string()),
    fullScrapedText: v.optional(v.string()),
    targetDurationSec: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  }).index("by_updatedAt", ["updatedAt"]),

  scenes: defineTable({
    deckId: v.id("decks"),
    order: v.number(),
    beatType: beatTypeValidator,
    title: v.string(),
    script: v.string(),
    visualCue: v.string(),
    keyPoints: v.array(v.string()),
    durationSec: v.number(),
    presenterStatus: v.union(
      v.literal("idle"),
      v.literal("generating"),
      v.literal("ready"),
      v.literal("error"),
    ),
    presenterMode: v.optional(
      v.union(v.literal("hedra"), v.literal("uploaded"), v.literal("preview")),
    ),
    presenterMessage: v.optional(v.string()),
    hedraGenerationId: v.optional(v.string()),
    hedraModelId: v.optional(v.string()),
    hedraVoiceId: v.optional(v.string()),
    portraitStorageId: v.optional(v.id("_storage")),
    audioStorageId: v.optional(v.id("_storage")),
    videoStorageId: v.optional(v.id("_storage")),
    captionStatus: v.union(
      v.literal("none"),
      v.literal("transcribing"),
      v.literal("ready"),
      v.literal("error"),
    ),
    captionSource: v.optional(
      v.union(v.literal("assemblyai"), v.literal("script-timed")),
    ),
    captionMessage: v.optional(v.string()),
    transcriptId: v.optional(v.string()),
    vttCaptions: v.optional(v.string()),
    captions: v.optional(v.array(captionSegmentValidator)),
    groundingScore: v.optional(v.number()),
    groundingClaims: v.optional(v.array(groundingClaimValidator)),
  }).index("by_deck_order", ["deckId", "order"]),

  comments: defineTable({
    deckId: v.id("decks"),
    sceneId: v.id("scenes"),
    author: v.string(),
    body: v.string(),
    resolved: v.boolean(),
    createdAt: v.number(),
  })
    .index("by_scene", ["sceneId", "createdAt"])
    .index("by_deck", ["deckId", "createdAt"]),

  reactions: defineTable({
    deckId: v.id("decks"),
    sceneId: v.id("scenes"),
    timestampMs: v.number(),
    kind: reactionKindValidator,
    author: v.string(),
    createdAt: v.number(),
  }).index("by_deck", ["deckId", "createdAt"]),
});
