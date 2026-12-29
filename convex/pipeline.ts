"use node";

import { v } from "convex/values";
import Firecrawl from "@mendable/firecrawl-js";
import { AssemblyAI } from "assemblyai";
import { generateText } from "ai";
import { convexGateway } from "@convex-dev/ai-sdk-provider";
import { action, env } from "./_generated/server";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { pitchStyleValidator } from "./schema";
import {
  buildDeterministicPitchFromScrape,
  buildScriptTimedCaptions,
  extractJsonObject,
  htmlToReadableText,
  normalizeAndValidateUrl,
  sanitizeDraftDeck,
  segmentsToVtt,
  type CaptionSegment,
} from "./pipelineHelpers";

const HEDRA_BASE_URL = "https://api.hedra.com/web-app/public";

// Minimal 2x2 warm-gradient PNG placeholder so Hedra image asset upload always
// receives a valid raster PNG when no custom portrait has been uploaded yet.
const FALLBACK_PORTRAIT_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAE0lEQVR42mP8z8Dw/z8DFAMBAQA0/wb9mU8h4QAAAABJRU5ErkJggg==";

export const ingestUrlAndBuildDeck = action({
  args: {
    sourceUrl: v.string(),
    pitchStyle: pitchStyleValidator,
    presenterName: v.string(),
    presenterPersona: v.string(),
    sceneCount: v.optional(v.number()),
  },
  handler: async (ctx, args): Promise<Id<"decks">> => {
    const normalizedUrl = normalizeAndValidateUrl(args.sourceUrl);
    const hostname = new URL(normalizedUrl).hostname.replace(/^www\./, "");
    const sceneCount = Math.max(3, Math.min(5, args.sceneCount ?? 4));

    const deckId: Id<"decks"> = await ctx.runMutation(
      internal.decks.createPendingDeck,
      {
        sourceUrl: normalizedUrl,
        title: hostname,
        pitchStyle: args.pitchStyle,
        presenterName: args.presenterName.trim() || "Alex Rivera",
        presenterPersona: args.presenterPersona.trim() || "Energetic Founder",
        brandColor: "#f97316",
      },
    );

    try {
      let pageTitle = hostname;
      let description = "";
      let ogImage: string | undefined;
      let markdown = "";
      let scrapeSource: "firecrawl" | "fallback" = "fallback";

      if (env.FIRECRAWL_API_KEY) {
        try {
          const firecrawl = new Firecrawl({ apiKey: env.FIRECRAWL_API_KEY });
          const doc = await firecrawl.scrape(normalizedUrl, {
            formats: ["markdown"],
            onlyMainContent: true,
          });
          markdown = (doc.markdown ?? "").slice(0, 12000);
          pageTitle = doc.metadata?.title?.trim() || hostname;
          description = doc.metadata?.description?.trim() || "";
          ogImage = doc.metadata?.ogImage ?? undefined;
          scrapeSource = "firecrawl";
        } catch (err) {
          console.warn(
            "Firecrawl scrape failed, falling back to direct fetch:",
            err instanceof Error ? err.message : String(err),
          );
        }
      }

      if (!markdown) {
        const res = await fetch(normalizedUrl, {
          headers: {
            "User-Agent": "CastDeckPitchStudio/1.0 (+https://buildbreak.sh)",
            Accept: "text/html,application/xhtml+xml,text/plain",
          },
        });
        if (!res.ok) {
          throw new Error(`Failed to fetch URL (${res.status})`);
        }
        const html = await res.text();
        const extracted = htmlToReadableText(html);
        pageTitle = extracted.title || hostname;
        description = extracted.description || "";
        ogImage = extracted.ogImage;
        markdown = extracted.markdown;
      }

      await ctx.runMutation(internal.decks.setDeckScrapeResult, {
        deckId,
        status: "scripting",
        statusMessage: `Generating ${sceneCount}-scene presenter script...`,
        scrapeSource,
        heroImageUrl: ogImage,
        scrapedExcerpt: markdown.slice(0, 1200),
        fullScrapedText: markdown.slice(0, 12000),
      });

      const deterministicFallback = buildDeterministicPitchFromScrape({
        url: normalizedUrl,
        pageTitle,
        description,
        markdown,
        pitchStyle: args.pitchStyle,
        sceneCount,
      });

      let finalDraft = deterministicFallback;
      let aiSource: "convex-ai-gateway" | "deterministic-fallback" =
        "deterministic-fallback";
      let aiModel: string | undefined;

      const gatewayModelId = "openai/gpt-4o-mini";
      try {
        const prompt = [
          `You are a pitch director creating a ${sceneCount}-scene video pitch deck for a product scraped from ${normalizedUrl}.`,
          `Pitch style: ${args.pitchStyle}. Presenter: ${args.presenterName} (${args.presenterPersona}).`,
          `Page title: ${pageTitle}`,
          description ? `Meta description: ${description}` : "",
          `Extracted product content:\n${markdown.slice(0, 6000)}`,
          `Return ONLY valid JSON matching:`,
          `{`,
          `  "title": "Short product name",`,
          `  "tagline": "One crisp sentence pitch",`,
          `  "productSummary": "Two sentence grounded summary",`,
          `  "scenes": [`,
          `    {`,
          `      "beatType": "hook" | "problem" | "solution" | "proof" | "cta",`,
          `      "title": "Scene title",`,
          `      "script": "2-3 natural spoken sentences for an AI presenter (25-45 words)",`,
          `      "visualCue": "What the slide/UI visual behind the presenter shows",`,
          `      "keyPoints": ["Bullet 1", "Bullet 2", "Bullet 3"],`,
          `      "durationSec": 12`,
          `    }`,
          `  ]`,
          `}`,
          `Produce exactly ${sceneCount} scenes grounded strictly in the scraped content.`,
        ]
          .filter(Boolean)
          .join("\n\n");

        const { text } = await generateText({
          model: convexGateway(gatewayModelId),
          prompt,
        });
        const parsed = extractJsonObject(text);
        finalDraft = sanitizeDraftDeck(parsed, deterministicFallback);
        aiSource = "convex-ai-gateway";
        aiModel = gatewayModelId;
      } catch (gatewayErr) {
        console.warn(
          "Convex AI Gateway unavailable, using deterministic script builder:",
          gatewayErr instanceof Error ? gatewayErr.message : String(gatewayErr),
        );
      }

      await ctx.runMutation(internal.decks.finalizeDeckWithScenes, {
        deckId,
        title: finalDraft.title,
        tagline: finalDraft.tagline,
        productSummary: finalDraft.productSummary,
        aiSource,
        aiModel,
        scenes: finalDraft.scenes,
      });

      return deckId;
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to build deck from URL";
      await ctx.runMutation(internal.decks.setDeckError, {
        deckId,
        message,
      });
      throw error;
    }
  },
});

async function hedraFetch(
  apiKey: string,
  path: string,
  init: RequestInit = {},
): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set("X-API-Key", apiKey);
  return await fetch(`${HEDRA_BASE_URL}${path}`, {
    ...init,
    headers,
  });
}

async function uploadHedraAsset(params: {
  apiKey: string;
  type: "image" | "audio";
  name: string;
  blob: Blob;
  filename: string;
}): Promise<string> {
  const createRes = await hedraFetch(params.apiKey, "/assets", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: params.name,
      type: params.type,
    }),
  });
  if (!createRes.ok) {
    throw new Error(
      `Hedra create ${params.type} asset failed (${createRes.status}): ${await createRes.text()}`,
    );
  }
  const created = (await createRes.json()) as { id?: string };
  if (!created.id) {
    throw new Error(`Hedra create ${params.type} asset returned no id`);
  }

  const form = new FormData();
  form.append("file", params.blob, params.filename);

  const uploadRes = await hedraFetch(
    params.apiKey,
    `/assets/${created.id}/upload`,
    {
      method: "POST",
      body: form,
    },
  );
  if (!uploadRes.ok) {
    throw new Error(
      `Hedra upload ${params.type} asset failed (${uploadRes.status}): ${await uploadRes.text()}`,
    );
  }

  return created.id;
}

export const generateScenePresenter = action({
  args: { sceneId: v.id("scenes") },
  handler: async (ctx, args): Promise<{ mode: "hedra" | "preview" }> => {
    const data = await ctx.runQuery(
      internal.scenes.getSceneWithMediaInternal,
      { sceneId: args.sceneId },
    );
    if (!data || !data.deck) {
      throw new Error("Scene not found");
    }

    const { scene, deck, portraitUrl, audioUrl } = data;

    await ctx.runMutation(internal.scenes.setPresenterProgress, {
      sceneId: args.sceneId,
      presenterStatus: "generating",
      presenterMessage: env.HEDRA_API_KEY
        ? "Submitting AI presenter job to Hedra..."
        : "Preparing Studio Presenter preview...",
    });

    if (!env.HEDRA_API_KEY) {
      if (scene.captionStatus === "none") {
        const timed = buildScriptTimedCaptions(
          scene.script,
          scene.durationSec,
          deck.presenterName,
        );
        await ctx.runMutation(internal.scenes.setCaptionProgress, {
          sceneId: args.sceneId,
          captionStatus: "ready",
          captionSource: "script-timed",
          captionMessage:
            "Script-timed captions ready (add audio + ASSEMBLYAI_API_KEY for live speech transcription).",
          vttCaptions: timed.vtt,
          captions: timed.captions,
        });
      }

      await ctx.runMutation(internal.scenes.setPresenterProgress, {
        sceneId: args.sceneId,
        presenterStatus: "ready",
        presenterMode: "preview",
        presenterMessage:
          "Studio Presenter preview ready (set HEDRA_API_KEY in Convex env for live Hedra AI video).",
      });
      return { mode: "preview" };
    }

    const apiKey = env.HEDRA_API_KEY;
    try {
      const modelsRes = await hedraFetch(apiKey, "/models");
      if (!modelsRes.ok) {
        throw new Error(`Hedra /models failed (${modelsRes.status})`);
      }
      const modelsPayload = (await modelsRes.json()) as Array<{
        id: string;
        name?: string;
        type?: string;
      }>;
      const chosenModel =
        modelsPayload.find((m) => m.type === "video") ?? modelsPayload[0];
      if (!chosenModel?.id) {
        throw new Error("No Hedra generation models returned by /models");
      }

      let portraitBlob: Blob;
      if (portraitUrl) {
        const imgRes = await fetch(portraitUrl);
        if (!imgRes.ok) {
          throw new Error("Failed to read stored presenter portrait");
        }
        portraitBlob = await imgRes.blob();
      } else if (deck.heroImageUrl && /\.(png|jpe?g|webp)(\?|$)/i.test(deck.heroImageUrl)) {
        const heroRes = await fetch(deck.heroImageUrl);
        portraitBlob = heroRes.ok
          ? await heroRes.blob()
          : new Blob([Buffer.from(FALLBACK_PORTRAIT_PNG_BASE64, "base64")], {
              type: "image/png",
            });
      } else {
        portraitBlob = new Blob(
          [Buffer.from(FALLBACK_PORTRAIT_PNG_BASE64, "base64")],
          { type: "image/png" },
        );
      }

      const startKeyframeId = await uploadHedraAsset({
        apiKey,
        type: "image",
        name: `${deck.title}-${scene.title}-portrait`,
        blob: portraitBlob,
        filename: "portrait.png",
      });

      let audioId: string | undefined;
      let voiceId: string | undefined;

      if (audioUrl) {
        const audioRes = await fetch(audioUrl);
        if (!audioRes.ok) {
          throw new Error("Failed to read stored scene audio");
        }
        const audioBlob = await audioRes.blob();
        audioId = await uploadHedraAsset({
          apiKey,
          type: "audio",
          name: `${deck.title}-${scene.title}-audio`,
          blob: audioBlob,
          filename: "voiceover.webm",
        });
      } else {
        const voicesRes = await hedraFetch(apiKey, "/voices");
        if (voicesRes.ok) {
          const voicesPayload = (await voicesRes.json()) as Array<{
            id: string;
            name?: string;
          }>;
          voiceId = voicesPayload[0]?.id;
        }
      }

      const generationBody: Record<string, unknown> = {
        type: "video",
        ai_model_id: chosenModel.id,
        start_keyframe_id: startKeyframeId,
        generated_video_inputs: {
          text_prompt: `${deck.presenterPersona} presenting: ${scene.script}`,
          aspect_ratio: "16:9",
          resolution: "720p",
        },
      };

      if (audioId) {
        generationBody.audio_id = audioId;
      } else if (voiceId) {
        generationBody.audio_generation = {
          type: "text_to_speech",
          voice_id: voiceId,
          text: scene.script,
        };
      }

      const genRes = await hedraFetch(apiKey, "/generations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(generationBody),
      });
      if (!genRes.ok) {
        throw new Error(
          `Hedra /generations failed (${genRes.status}): ${await genRes.text()}`,
        );
      }

      const genCreated = (await genRes.json()) as { id?: string };
      if (!genCreated.id) {
        throw new Error("Hedra /generations returned no job id");
      }

      await ctx.runMutation(internal.scenes.setPresenterProgress, {
        sceneId: args.sceneId,
        presenterStatus: "generating",
        presenterMessage: `Hedra job ${genCreated.id} queued...`,
        hedraGenerationId: genCreated.id,
        hedraModelId: chosenModel.id,
        hedraVoiceId: voiceId,
      });

      let downloadUrl: string | undefined;
      for (let attempt = 0; attempt < 30; attempt += 1) {
        await new Promise((resolve) => setTimeout(resolve, 3000));
        const statusRes = await hedraFetch(
          apiKey,
          `/generations/${genCreated.id}/status`,
        );
        if (!statusRes.ok) {
          continue;
        }
        const statusJson = (await statusRes.json()) as {
          status?: string;
          url?: string;
          download_url?: string;
          error_message?: string;
        };
        if (statusJson.status === "complete") {
          downloadUrl = statusJson.url ?? statusJson.download_url;
          break;
        }
        if (statusJson.status === "error") {
          throw new Error(
            statusJson.error_message || "Hedra generation failed",
          );
        }
      }

      if (!downloadUrl) {
        throw new Error("Hedra generation timed out before completing");
      }

      const videoRes = await fetch(downloadUrl);
      if (!videoRes.ok) {
        throw new Error(`Failed to download Hedra clip (${videoRes.status})`);
      }
      const videoBlob = await videoRes.blob();
      const videoStorageId = await ctx.storage.store(videoBlob);

      await ctx.runMutation(internal.scenes.setPresenterProgress, {
        sceneId: args.sceneId,
        presenterStatus: "ready",
        presenterMode: "hedra",
        presenterMessage: "Hedra AI presenter clip stored in Convex Storage.",
        videoStorageId,
      });

      return { mode: "hedra" };
    } catch (error) {
      const msg =
        error instanceof Error ? error.message : "Hedra generation error";
      await ctx.runMutation(internal.scenes.setPresenterProgress, {
        sceneId: args.sceneId,
        presenterStatus: "error",
        presenterMessage: msg,
      });
      throw error;
    }
  },
});

export const transcribeSceneAudio = action({
  args: { sceneId: v.id("scenes") },
  handler: async (
    ctx,
    args,
  ): Promise<{ source: "assemblyai" | "script-timed" }> => {
    const data = await ctx.runQuery(
      internal.scenes.getSceneWithMediaInternal,
      { sceneId: args.sceneId },
    );
    if (!data || !data.deck) {
      throw new Error("Scene not found");
    }

    const { scene, deck, audioUrl, videoUrl } = data;
    const mediaUrl = audioUrl ?? videoUrl;

    await ctx.runMutation(internal.scenes.setCaptionProgress, {
      sceneId: args.sceneId,
      captionStatus: "transcribing",
      captionMessage:
        env.ASSEMBLYAI_API_KEY && mediaUrl
          ? "Transcribing speaker captions with AssemblyAI..."
          : "Generating synced script captions...",
    });

    if (env.ASSEMBLYAI_API_KEY && mediaUrl) {
      try {
        const client = new AssemblyAI({ apiKey: env.ASSEMBLYAI_API_KEY });
        const transcript = await client.transcripts.transcribe({
          audio: mediaUrl,
          speaker_labels: true,
        });
        if (transcript.status === "error") {
          throw new Error(transcript.error || "AssemblyAI transcription failed");
        }

        const vtt = await client.transcripts.subtitles(
          transcript.id,
          "vtt",
          38,
        );

        let captions: CaptionSegment[] = [];
        if (transcript.utterances && transcript.utterances.length > 0) {
          captions = transcript.utterances.map((u) => ({
            startMs: u.start,
            endMs: u.end,
            speaker: `Speaker ${u.speaker}`,
            text: u.text,
          }));
        } else if (transcript.words && transcript.words.length > 0) {
          for (let i = 0; i < transcript.words.length; i += 8) {
            const slice = transcript.words.slice(i, i + 8);
            captions.push({
              startMs: slice[0].start,
              endMs: slice[slice.length - 1].end,
              speaker: deck.presenterName,
              text: slice.map((w) => w.text).join(" "),
            });
          }
        } else if (transcript.text) {
          captions = buildScriptTimedCaptions(
            transcript.text,
            scene.durationSec,
            deck.presenterName,
          ).captions;
        }

        const normalizedVtt = vtt || segmentsToVtt(captions);

        await ctx.runMutation(internal.scenes.setCaptionProgress, {
          sceneId: args.sceneId,
          captionStatus: "ready",
          captionSource: "assemblyai",
          captionMessage: `AssemblyAI transcribed ${captions.length} timed caption segments.`,
          transcriptId: transcript.id,
          vttCaptions: normalizedVtt,
          captions,
        });

        return { source: "assemblyai" };
      } catch (error) {
        const msg =
          error instanceof Error ? error.message : "AssemblyAI request failed";
        await ctx.runMutation(internal.scenes.setCaptionProgress, {
          sceneId: args.sceneId,
          captionStatus: "error",
          captionMessage: msg,
        });
        throw error;
      }
    }

    const timed = buildScriptTimedCaptions(
      scene.script,
      scene.durationSec,
      deck.presenterName,
    );
    await ctx.runMutation(internal.scenes.setCaptionProgress, {
      sceneId: args.sceneId,
      captionStatus: "ready",
      captionSource: "script-timed",
      captionMessage: mediaUrl
        ? "Script-timed captions generated (set ASSEMBLYAI_API_KEY for AssemblyAI speech transcription)."
        : "Script-timed captions generated (record/upload audio and set ASSEMBLYAI_API_KEY for AssemblyAI diarization).",
      vttCaptions: timed.vtt,
      captions: timed.captions,
    });

    return { source: "script-timed" };
  },
});
