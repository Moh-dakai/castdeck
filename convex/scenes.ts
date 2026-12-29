import { v } from "convex/values";
import { internalMutation, internalQuery, mutation } from "./_generated/server";
import { beatTypeValidator, captionSegmentValidator } from "./schema";
import {
  buildScriptTimedCaptions,
  verifyScriptAgainstSource,
} from "./pipelineHelpers";

export const generateUploadUrl = mutation({
  args: {},
  handler: async (ctx) => {
    return await ctx.storage.generateUploadUrl();
  },
});

export const getSceneWithMediaInternal = internalQuery({
  args: { sceneId: v.id("scenes") },
  handler: async (ctx, args) => {
    const scene = await ctx.db.get("scenes", args.sceneId);
    if (!scene) {
      return null;
    }
    const deck = await ctx.db.get("decks", scene.deckId);
    const portraitUrl = scene.portraitStorageId
      ? await ctx.storage.getUrl(scene.portraitStorageId)
      : null;
    const audioUrl = scene.audioStorageId
      ? await ctx.storage.getUrl(scene.audioStorageId)
      : null;
    const videoUrl = scene.videoStorageId
      ? await ctx.storage.getUrl(scene.videoStorageId)
      : null;
    return { scene, deck, portraitUrl, audioUrl, videoUrl };
  },
});

export const updateSceneContent = mutation({
  args: {
    sceneId: v.id("scenes"),
    title: v.string(),
    beatType: beatTypeValidator,
    script: v.string(),
    visualCue: v.string(),
    keyPoints: v.array(v.string()),
    durationSec: v.number(),
  },
  handler: async (ctx, args) => {
    const scene = await ctx.db.get("scenes", args.sceneId);
    if (!scene) {
      throw new Error("Scene not found");
    }
    const deck = await ctx.db.get("decks", scene.deckId);
    const sourceText =
      deck?.fullScrapedText || deck?.scrapedExcerpt || deck?.productSummary || "";
    const grounding = verifyScriptAgainstSource(args.script, sourceText);
    const durationSec = Math.max(4, Math.min(90, Math.round(args.durationSec)));
    const timed = buildScriptTimedCaptions(
      args.script,
      durationSec,
      deck?.presenterName,
    );

    await ctx.db.patch("scenes", args.sceneId, {
      title: args.title.trim() || scene.title,
      beatType: args.beatType,
      script: args.script,
      visualCue: args.visualCue,
      keyPoints: args.keyPoints.map((p) => p.trim()).filter(Boolean),
      durationSec,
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
    await ctx.db.patch("decks", scene.deckId, { updatedAt: Date.now() });
  },
});

export const addScene = mutation({
  args: {
    deckId: v.id("decks"),
    beatType: beatTypeValidator,
    title: v.string(),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("scenes")
      .withIndex("by_deck_order", (q) => q.eq("deckId", args.deckId))
      .order("asc")
      .take(50);

    const nextOrder =
      existing.length > 0 ? existing[existing.length - 1].order + 1 : 0;

    const deck = await ctx.db.get("decks", args.deckId);
    const defaultScript =
      "Explain the next core insight clearly for your audience.";
    const sourceText =
      deck?.fullScrapedText || deck?.scrapedExcerpt || deck?.productSummary || "";
    const grounding = verifyScriptAgainstSource(defaultScript, sourceText);
    const timed = buildScriptTimedCaptions(
      defaultScript,
      12,
      deck?.presenterName,
    );

    const sceneId = await ctx.db.insert("scenes", {
      deckId: args.deckId,
      order: nextOrder,
      beatType: args.beatType,
      title: args.title.trim() || "New Pitch Scene",
      script: defaultScript,
      visualCue: "Product UI spotlight with live metrics overlay.",
      keyPoints: ["Clear value proposition", "Live interactive walkthrough"],
      durationSec: 12,
      presenterStatus: "idle",
      captionStatus: "ready",
      captionSource: "script-timed",
      vttCaptions: timed.vtt,
      captions: timed.captions,
      groundingScore: grounding.score,
      groundingClaims: grounding.claims,
    });

    await ctx.db.patch("decks", args.deckId, { updatedAt: Date.now() });
    return sceneId;
  },
});

export const moveScene = mutation({
  args: {
    sceneId: v.id("scenes"),
    direction: v.union(v.literal("up"), v.literal("down")),
  },
  handler: async (ctx, args) => {
    const scene = await ctx.db.get("scenes", args.sceneId);
    if (!scene) {
      throw new Error("Scene not found");
    }
    const scenes = await ctx.db
      .query("scenes")
      .withIndex("by_deck_order", (q) => q.eq("deckId", scene.deckId))
      .order("asc")
      .take(50);

    const idx = scenes.findIndex((s) => s._id === args.sceneId);
    if (idx === -1) return;

    const swapIdx = args.direction === "up" ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= scenes.length) return;

    const target = scenes[swapIdx];
    await ctx.db.patch("scenes", scene._id, { order: target.order });
    await ctx.db.patch("scenes", target._id, { order: scene.order });
    await ctx.db.patch("decks", scene.deckId, { updatedAt: Date.now() });
  },
});

export const deleteScene = mutation({
  args: { sceneId: v.id("scenes") },
  handler: async (ctx, args) => {
    const scene = await ctx.db.get("scenes", args.sceneId);
    if (!scene) return;

    if (scene.portraitStorageId) {
      await ctx.storage.delete(scene.portraitStorageId);
    }
    if (scene.audioStorageId) {
      await ctx.storage.delete(scene.audioStorageId);
    }
    if (scene.videoStorageId) {
      await ctx.storage.delete(scene.videoStorageId);
    }

    const sceneComments = await ctx.db
      .query("comments")
      .withIndex("by_scene", (q) => q.eq("sceneId", args.sceneId))
      .take(100);
    for (const c of sceneComments) {
      await ctx.db.delete("comments", c._id);
    }

    await ctx.db.delete("scenes", args.sceneId);
    await ctx.db.patch("decks", scene.deckId, { updatedAt: Date.now() });
  },
});

export const attachUploadedMedia = mutation({
  args: {
    sceneId: v.id("scenes"),
    kind: v.union(v.literal("portrait"), v.literal("audio"), v.literal("video")),
    storageId: v.id("_storage"),
  },
  handler: async (ctx, args) => {
    const scene = await ctx.db.get("scenes", args.sceneId);
    if (!scene) {
      throw new Error("Scene not found");
    }

    if (args.kind === "portrait") {
      if (scene.portraitStorageId) {
        await ctx.storage.delete(scene.portraitStorageId);
      }
      await ctx.db.patch("scenes", args.sceneId, {
        portraitStorageId: args.storageId,
      });
    } else if (args.kind === "audio") {
      if (scene.audioStorageId) {
        await ctx.storage.delete(scene.audioStorageId);
      }
      await ctx.db.patch("scenes", args.sceneId, {
        audioStorageId: args.storageId,
      });
    } else {
      if (scene.videoStorageId) {
        await ctx.storage.delete(scene.videoStorageId);
      }
      await ctx.db.patch("scenes", args.sceneId, {
        videoStorageId: args.storageId,
        presenterStatus: "ready",
        presenterMode: "uploaded",
        presenterMessage: "Custom presenter clip stored in Convex File Storage",
      });
    }

    await ctx.db.patch("decks", scene.deckId, { updatedAt: Date.now() });
  },
});

export const setPresenterProgress = internalMutation({
  args: {
    sceneId: v.id("scenes"),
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
    videoStorageId: v.optional(v.id("_storage")),
  },
  handler: async (ctx, args) => {
    const scene = await ctx.db.get("scenes", args.sceneId);
    if (!scene) return;
    await ctx.db.patch("scenes", args.sceneId, {
      presenterStatus: args.presenterStatus,
      presenterMode: args.presenterMode ?? scene.presenterMode,
      presenterMessage: args.presenterMessage,
      hedraGenerationId: args.hedraGenerationId ?? scene.hedraGenerationId,
      hedraModelId: args.hedraModelId ?? scene.hedraModelId,
      hedraVoiceId: args.hedraVoiceId ?? scene.hedraVoiceId,
      videoStorageId: args.videoStorageId ?? scene.videoStorageId,
    });
    await ctx.db.patch("decks", scene.deckId, { updatedAt: Date.now() });
  },
});

export const setCaptionProgress = internalMutation({
  args: {
    sceneId: v.id("scenes"),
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
  },
  handler: async (ctx, args) => {
    const scene = await ctx.db.get("scenes", args.sceneId);
    if (!scene) return;
    await ctx.db.patch("scenes", args.sceneId, {
      captionStatus: args.captionStatus,
      captionSource: args.captionSource ?? scene.captionSource,
      captionMessage: args.captionMessage,
      transcriptId: args.transcriptId ?? scene.transcriptId,
      vttCaptions: args.vttCaptions ?? scene.vttCaptions,
      captions: args.captions ?? scene.captions,
    });
    await ctx.db.patch("decks", scene.deckId, { updatedAt: Date.now() });
  },
});
