/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { describe, expect, it } from "vitest";
import { api, internal } from "./_generated/api";
import schema from "./schema";
import {
  buildDeterministicPitchFromScrape,
  buildScriptTimedCaptions,
  normalizeAndValidateUrl,
  verifyScriptAgainstSource,
} from "./pipelineHelpers";

const modules = import.meta.glob([
  "./**/*.ts",
  "!./pipeline.ts",
  "!./**/*.test.ts",
]);

describe("CastDeck backend & helpers", () => {
  it("normalizes public URLs and blocks private/local targets", () => {
    expect(normalizeAndValidateUrl("convex.dev")).toBe("https://convex.dev/");
    expect(normalizeAndValidateUrl("https://firecrawl.dev/docs")).toBe(
      "https://firecrawl.dev/docs",
    );
    expect(() => normalizeAndValidateUrl("http://localhost:3210")).toThrow();
    expect(() => normalizeAndValidateUrl("http://127.0.0.1:8080")).toThrow();
    expect(() => normalizeAndValidateUrl("http://192.168.1.10")).toThrow();
    expect(() => normalizeAndValidateUrl("ftp://example.com")).toThrow();
  });

  it("builds deterministic scenes and WebVTT captions from scraped text", () => {
    const draft = buildDeterministicPitchFromScrape({
      url: "https://example.com",
      pageTitle: "Acme Flow — Ship Faster",
      description: "Automated release checklists for fast-moving teams.",
      markdown: "# Acme Flow\n\nEliminate manual launch steps in seconds.",
      pitchStyle: "founder-launch",
      sceneCount: 4,
    });
    expect(draft.title).toBe("Acme Flow");
    expect(draft.scenes).toHaveLength(4);
    expect(draft.scenes[0].beatType).toBe("hook");
    expect(draft.scenes[3].beatType).toBe("cta");

    const timed = buildScriptTimedCaptions(
      "First sentence here. Second sentence follows.",
      10,
      "Alex",
    );
    expect(timed.captions).toHaveLength(2);
    expect(timed.vtt).toContain("WEBVTT");
    expect(timed.vtt).toContain("<v Alex>");
  });

  it("creates, edits, reorders, comments on, and serves a deck via HTTP", async () => {
    const t = convexTest(schema, modules);

    const deckId = await t.mutation(api.decks.createSampleDeck, {});
    const decks = await t.query(api.decks.listDecks, {});
    expect(decks).toHaveLength(1);
    expect(decks[0]._id).toBe(deckId);

    await t.mutation(api.decks.updateDeckMeta, {
      deckId,
      title: "CastDeck Live Demo",
      tagline: "Updated tagline for judges",
      presenterName: "Maya Lin",
      presenterPersona: "Technical Lead",
    });

    const initialWorkspace = await t.query(api.decks.getDeckWorkspace, {
      deckId,
    });
    expect(initialWorkspace?.deck.title).toBe("CastDeck Live Demo");
    expect(initialWorkspace?.scenes).toHaveLength(4);

    const firstSceneId = initialWorkspace!.scenes[0]._id;
    const secondSceneId = initialWorkspace!.scenes[1]._id;

    await t.mutation(api.scenes.moveScene, {
      sceneId: firstSceneId,
      direction: "down",
    });

    const reorderedWorkspace = await t.query(api.decks.getDeckWorkspace, {
      deckId,
    });
    expect(reorderedWorkspace?.scenes[0]._id).toBe(secondSceneId);
    expect(reorderedWorkspace?.scenes[1]._id).toBe(firstSceneId);

    const commentId = await t.mutation(api.comments.addComment, {
      deckId,
      sceneId: firstSceneId,
      author: "Director 101",
      body: "Tighten the opening hook!",
    });
    await t.mutation(api.comments.toggleResolved, { commentId });

    const afterComment = await t.query(api.decks.getDeckWorkspace, { deckId });
    expect(afterComment?.comments[0].resolved).toBe(true);

    await t.mutation(internal.scenes.setCaptionProgress, {
      sceneId: firstSceneId,
      captionStatus: "ready",
      captionSource: "script-timed",
      vttCaptions: "WEBVTT\n\n1\n00:00:00.000 --> 00:00:05.000\nHello world\n",
      captions: [{ startMs: 0, endMs: 5000, speaker: "Maya Lin", text: "Hello world" }],
    });

    const healthRes = await t.fetch("/api/health", { method: "GET" });
    expect(healthRes.status).toBe(200);
    const healthJson = (await healthRes.json()) as { ok: boolean; app: string };
    expect(healthJson.ok).toBe(true);
    expect(healthJson.app).toBe("CastDeck");

    const deckRes = await t.fetch(`/api/deck?id=${deckId}`, { method: "GET" });
    expect(deckRes.status).toBe(200);

    const vttRes = await t.fetch(`/api/scene.vtt?sceneId=${firstSceneId}`, {
      method: "GET",
    });
    expect(vttRes.status).toBe(200);
    expect(await vttRes.text()).toContain("Hello world");

    await t.mutation(api.reactions.sendReaction, {
      deckId,
      sceneId: firstSceneId,
      timestampMs: 2500,
      kind: "fire",
      author: "Viewer 1",
    });
    const withReaction = await t.query(api.decks.getDeckWorkspace, { deckId });
    expect(withReaction?.reactions).toHaveLength(1);
    expect(withReaction?.reactions[0].kind).toBe("fire");

    await t.mutation(api.decks.fitDeckToBudget, {
      deckId,
      targetDurationSec: 28,
    });
    const fitted = await t.query(api.decks.getDeckWorkspace, { deckId });
    const totalFittedSec = (fitted?.scenes ?? []).reduce(
      (sum, s) => sum + s.durationSec,
      0,
    );
    expect(totalFittedSec).toBeLessThanOrEqual(28);
  });

  it("flags fabricated metrics and verifies source-grounded claims", () => {
    const source =
      "CastDeck scrapes product URLs with Firecrawl and syncs scenes in under 50ms on Convex.";
    const report = verifyScriptAgainstSource(
      "CastDeck scrapes product URLs with Firecrawl in under 50ms. It guarantees $999 revenue overnight.",
      source,
    );
    expect(report.claims).toHaveLength(2);
    expect(report.claims[0].verified).toBe(true);
    expect(report.claims[1].verified).toBe(false);
    expect(report.claims[1].reason).toContain("$999");
    expect(report.score).toBe(50);
  });
});
