import { v } from "convex/values";
import { mutation } from "./_generated/server";
import { reactionKindValidator } from "./schema";

export const sendReaction = mutation({
  args: {
    deckId: v.id("decks"),
    sceneId: v.id("scenes"),
    timestampMs: v.number(),
    kind: reactionKindValidator,
    author: v.string(),
  },
  handler: async (ctx, args) => {
    const scene = await ctx.db.get("scenes", args.sceneId);
    if (!scene || scene.deckId !== args.deckId) {
      throw new Error("Scene does not belong to deck");
    }

    const id = await ctx.db.insert("reactions", {
      deckId: args.deckId,
      sceneId: args.sceneId,
      timestampMs: Math.max(0, Math.round(args.timestampMs)),
      kind: args.kind,
      author: args.author.trim() || "Viewer",
      createdAt: Date.now(),
    });
    await ctx.db.patch("decks", args.deckId, { updatedAt: Date.now() });
    return id;
  },
});

export const clearDeckReactions = mutation({
  args: { deckId: v.id("decks") },
  handler: async (ctx, args) => {
    const reactions = await ctx.db
      .query("reactions")
      .withIndex("by_deck", (q) => q.eq("deckId", args.deckId))
      .take(200);
    for (const r of reactions) {
      await ctx.db.delete("reactions", r._id);
    }
    await ctx.db.patch("decks", args.deckId, { updatedAt: Date.now() });
  },
});
