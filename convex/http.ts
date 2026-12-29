import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";

const http = httpRouter();

http.route({
  path: "/api/health",
  method: "GET",
  handler: httpAction(async (ctx) => {
    const partnerStatus = await ctx.runQuery(api.decks.getPartnerStatus, {});
    return Response.json(
      {
        ok: true,
        app: "CastDeck",
        partners: partnerStatus,
      },
      { status: 200 },
    );
  }),
});

http.route({
  path: "/api/deck",
  method: "GET",
  handler: httpAction(async (ctx, request) => {
    const url = new URL(request.url);
    const deckId = url.searchParams.get("id");
    if (!deckId) {
      return Response.json({ error: "Missing id query param" }, { status: 400 });
    }
    try {
      const workspace = await ctx.runQuery(api.decks.getDeckWorkspace, {
        deckId: deckId as Id<"decks">,
      });
      if (!workspace) {
        return Response.json({ error: "Deck not found" }, { status: 404 });
      }
      return Response.json(workspace, { status: 200 });
    } catch {
      return Response.json({ error: "Invalid deck id" }, { status: 400 });
    }
  }),
});

http.route({
  path: "/api/scene.vtt",
  method: "GET",
  handler: httpAction(async (ctx, request) => {
    const url = new URL(request.url);
    const sceneId = url.searchParams.get("sceneId");
    if (!sceneId) {
      return new Response("Missing sceneId query param", { status: 400 });
    }
    try {
      const data = await ctx.runQuery(
        internal.scenes.getSceneWithMediaInternal,
        { sceneId: sceneId as Id<"scenes"> },
      );
      if (!data) {
        return new Response("Scene not found", { status: 404 });
      }
      const vtt = data.scene.vttCaptions || "WEBVTT\n\n";
      return new Response(vtt, {
        status: 200,
        headers: {
          "Content-Type": "text/vtt; charset=utf-8",
          "Cache-Control": "no-store",
        },
      });
    } catch {
      return new Response("Invalid sceneId", { status: 400 });
    }
  }),
});

export default http;
