import { v } from "convex/values";
import { mutation } from "./_generated/server";

export const addComment = mutation({
  args: {
    deckId: v.id("decks"),
    sceneId: v.id("scenes"),
    author: v.string(),
    body: v.string(),
  },
  handler: async (ctx, args) => {
    const body = args.body.trim();
    if (!body) {
      throw new Error("Comment cannot be empty");
    }
    const scene = await ctx.db.get("scenes", args.sceneId);
    if (!scene || scene.deckId !== args.deckId) {
      throw new Error("Scene does not belong to deck");
    }

    const id = await ctx.db.insert("comments", {
      deckId: args.deckId,
      sceneId: args.sceneId,
      author: args.author.trim() || "Collaborator",
      body,
      resolved: false,
      createdAt: Date.now(),
    });
    await ctx.db.patch("decks", args.deckId, { updatedAt: Date.now() });
    return id;
  },
});

export const toggleResolved = mutation({
  args: { commentId: v.id("comments") },
  handler: async (ctx, args) => {
    const comment = await ctx.db.get("comments", args.commentId);
    if (!comment) return;
    await ctx.db.patch("comments", args.commentId, {
      resolved: !comment.resolved,
    });
    await ctx.db.patch("decks", comment.deckId, { updatedAt: Date.now() });
  },
});
