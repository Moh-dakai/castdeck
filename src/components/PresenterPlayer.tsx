import { useEffect, useRef, useState } from "react";
import {
  Download,
  Film,
  Flame,
  HelpCircle,
  Loader2,
  Pause,
  Play,
  ShieldCheck,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { Id } from "../../convex/_generated/dataModel";

export interface StudioScene {
  _id: Id<"scenes">;
  deckId: Id<"decks">;
  order: number;
  beatType: "hook" | "problem" | "solution" | "proof" | "cta";
  title: string;
  script: string;
  visualCue: string;
  keyPoints: string[];
  durationSec: number;
  presenterStatus: "idle" | "generating" | "ready" | "error";
  presenterMode?: "hedra" | "uploaded" | "preview";
  presenterMessage?: string;
  portraitUrl: string | null;
  audioUrl: string | null;
  videoUrl: string | null;
  captionStatus: "none" | "transcribing" | "ready" | "error";
  captionSource?: "assemblyai" | "script-timed";
  captionMessage?: string;
  vttCaptions?: string;
  captions?: Array<{
    startMs: number;
    endMs: number;
    speaker?: string;
    text: string;
  }>;
  groundingScore?: number;
  groundingClaims?: Array<{
    sentence: string;
    verified: boolean;
    matchedQuote?: string;
    reason: string;
  }>;
}

export interface TimelineReaction {
  _id: Id<"reactions">;
  sceneId: Id<"scenes">;
  timestampMs: number;
  kind: "fire" | "question" | "proof";
  author: string;
}

const BEAT_COLORS: Record<StudioScene["beatType"], string> = {
  hook: "bg-orange-500/20 text-orange-300 border-orange-500/40",
  problem: "bg-rose-500/20 text-rose-300 border-rose-500/40",
  solution: "bg-cyan-500/20 text-cyan-300 border-cyan-500/40",
  proof: "bg-emerald-500/20 text-emerald-300 border-emerald-500/40",
  cta: "bg-violet-500/20 text-violet-300 border-violet-500/40",
};

export function PresenterPlayer({
  deckTitle,
  presenterName,
  presenterPersona,
  scenes,
  selectedSceneIndex,
  onSelectSceneIndex,
  reactions,
  onSendReaction,
}: {
  deckTitle: string;
  presenterName: string;
  presenterPersona: string;
  scenes: StudioScene[];
  selectedSceneIndex: number;
  onSelectSceneIndex: (index: number) => void;
  reactions: TimelineReaction[];
  onSendReaction: (
    sceneId: Id<"scenes">,
    kind: "fire" | "question" | "proof",
    timestampMs: number,
  ) => Promise<void>;
}) {
  const activeScene = scenes[selectedSceneIndex] ?? scenes[0];
  const [isPlaying, setIsPlaying] = useState(false);
  const [playAllReel, setPlayAllReel] = useState(true);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [exportingWebm, setExportingWebm] = useState(false);
  const [exportStatus, setExportStatus] = useState<string | null>(null);
  const [playbackProgress, setPlaybackProgress] = useState<{
    sceneId: string;
    ms: number;
  }>({ sceneId: "", ms: 0 });

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const activeSceneId = activeScene?._id ?? "";
  const elapsedMs =
    playbackProgress.sceneId === activeSceneId ? playbackProgress.ms : 0;
  const elapsedMsRef = useRef(0);
  useEffect(() => {
    elapsedMsRef.current = elapsedMs;
  }, [elapsedMs]);

  const hasVideo = Boolean(activeScene?.videoUrl);
  const hasAudio = Boolean(activeScene?.audioUrl);
  const sceneDurationMs = Math.max(4000, (activeScene?.durationSec ?? 12) * 1000);
  const activeScript = activeScene?.script ?? "";

  useEffect(() => {
    if (!isPlaying || !activeSceneId) {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
      videoRef.current?.pause();
      audioRef.current?.pause();
      return;
    }

    if (hasVideo && videoRef.current) {
      void videoRef.current.play().catch(() => {});
      return;
    }

    if (hasAudio && audioRef.current) {
      void audioRef.current.play().catch(() => {});
      return;
    }

    if (
      voiceEnabled &&
      typeof window !== "undefined" &&
      "speechSynthesis" in window
    ) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(activeScript);
      utterance.rate = 1.02;
      window.speechSynthesis.speak(utterance);
    }

    const startOffset =
      playbackProgress.sceneId === activeSceneId ? elapsedMsRef.current : 0;
    const startTime = performance.now() - startOffset;
    const timer = window.setInterval(() => {
      const next = performance.now() - startTime;
      if (next >= sceneDurationMs) {
        if (playAllReel && selectedSceneIndex < scenes.length - 1) {
          setPlaybackProgress({ sceneId: activeSceneId, ms: 0 });
          onSelectSceneIndex(selectedSceneIndex + 1);
        } else {
          setIsPlaying(false);
          setPlaybackProgress({ sceneId: activeSceneId, ms: sceneDurationMs });
        }
      } else {
        setPlaybackProgress({ sceneId: activeSceneId, ms: next });
      }
    }, 100);

    return () => {
      window.clearInterval(timer);
      if ("speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [
    isPlaying,
    activeSceneId,
    activeScript,
    hasVideo,
    hasAudio,
    voiceEnabled,
    playAllReel,
    selectedSceneIndex,
    scenes.length,
    sceneDurationMs,
    onSelectSceneIndex,
    playbackProgress.sceneId,
  ]);

  const activeCaption = activeScene?.captions?.length
    ? (activeScene.captions.find(
        (cap) => elapsedMs >= cap.startMs && elapsedMs <= cap.endMs,
      ) ?? activeScene.captions[0])
    : null;

  if (!activeScene) {
    return null;
  }

  const seekToMs = (ms: number) => {
    const clamped = Math.max(0, Math.min(sceneDurationMs, ms));
    setPlaybackProgress({ sceneId: activeSceneId, ms: clamped });
    if (videoRef.current && hasVideo) {
      videoRef.current.currentTime = clamped / 1000;
    }
    if (audioRef.current && hasAudio) {
      audioRef.current.currentTime = clamped / 1000;
    }
  };

  const downloadVtt = () => {
    if (!activeScene.vttCaptions) return;
    const blob = new Blob([activeScene.vttCaptions], { type: "text/vtt" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${deckTitle.toLowerCase().replace(/\s+/g, "-")}-scene-${selectedSceneIndex + 1}.vtt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportSceneWebm = async () => {
    if (exportingWebm || typeof document === "undefined") return;
    const canvas = document.createElement("canvas");
    canvas.width = 1280;
    canvas.height = 720;
    const ctx2d = canvas.getContext("2d");
    if (!ctx2d || typeof canvas.captureStream !== "function") {
      setExportStatus("Browser canvas recording unavailable.");
      return;
    }

    setExportingWebm(true);
    setExportStatus("Rendering WebM...");
    const stream = canvas.captureStream(30);
    const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
      ? "video/webm;codecs=vp9"
      : "video/webm";
    const recorder = new MediaRecorder(stream, { mimeType });
    const chunks: Blob[] = [];
    recorder.ondataavailable = (ev) => {
      if (ev.data.size > 0) chunks.push(ev.data);
    };

    const durationMs = Math.min(15000, Math.max(4000, activeScene.durationSec * 1000));
    const startedAt = performance.now();

    const drawFrame = (now: number) => {
      const elapsed = Math.min(durationMs, now - startedAt);
      const pct = elapsed / durationMs;

      ctx2d.fillStyle = "#09090b";
      ctx2d.fillRect(0, 0, 1280, 720);

      // Header pill
      ctx2d.fillStyle = "#f97316";
      ctx2d.font = "bold 22px sans-serif";
      ctx2d.fillText(
        `${deckTitle.toUpperCase()}  •  ${activeScene.beatType.toUpperCase()}`,
        64,
        74,
      );

      // Slide title
      ctx2d.fillStyle = "#ffffff";
      ctx2d.font = "bold 46px sans-serif";
      ctx2d.fillText(activeScene.title.slice(0, 44), 64, 146);

      // Key points
      ctx2d.fillStyle = "#d4d4d8";
      ctx2d.font = "28px sans-serif";
      activeScene.keyPoints.slice(0, 3).forEach((kp, idx) => {
        ctx2d.fillText(`• ${kp.slice(0, 62)}`, 72, 230 + idx * 58);
      });

      // Presenter card
      ctx2d.fillStyle = "#18181b";
      ctx2d.fillRect(920, 140, 296, 360);
      ctx2d.strokeStyle = "#f97316";
      ctx2d.lineWidth = 3;
      ctx2d.strokeRect(920, 140, 296, 360);

      ctx2d.beginPath();
      ctx2d.arc(1068, 275, 64 + Math.sin(elapsed / 140) * 5, 0, Math.PI * 2);
      ctx2d.fillStyle = "rgba(249, 115, 22, 0.22)";
      ctx2d.fill();

      ctx2d.fillStyle = "#ffffff";
      ctx2d.font = "bold 24px sans-serif";
      ctx2d.textAlign = "center";
      ctx2d.fillText(presenterName, 1068, 395);
      ctx2d.fillStyle = "#a1a1aa";
      ctx2d.font = "18px sans-serif";
      ctx2d.fillText(presenterPersona, 1068, 428);
      ctx2d.textAlign = "left";

      // Caption bar
      const cue =
        activeScene.captions?.find(
          (c) => elapsed >= c.startMs && elapsed <= c.endMs,
        )?.text ?? activeScene.script;
      ctx2d.fillStyle = "rgba(0,0,0,0.85)";
      ctx2d.fillRect(64, 565, 1152, 86);
      ctx2d.fillStyle = "#f4f4f5";
      ctx2d.font = "24px sans-serif";
      ctx2d.fillText(cue.slice(0, 86), 88, 616);

      // Progress bar
      ctx2d.fillStyle = "#27272a";
      ctx2d.fillRect(64, 676, 1152, 8);
      ctx2d.fillStyle = "#f97316";
      ctx2d.fillRect(64, 676, 1152 * pct, 8);

      setExportStatus(`Recording ${Math.round(pct * 100)}%`);
    };

    await new Promise<void>((resolve) => {
      recorder.onstop = () => {
        const blob = new Blob(chunks, { type: "video/webm" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `${deckTitle.toLowerCase().replace(/\s+/g, "-")}-scene-${selectedSceneIndex + 1}.webm`;
        a.click();
        URL.revokeObjectURL(url);
        resolve();
      };

      recorder.start(250);
      const interval = window.setInterval(() => {
        const now = performance.now();
        drawFrame(now);
        if (now - startedAt >= durationMs) {
          window.clearInterval(interval);
          recorder.stop();
        }
      }, 33);
    });

    setExportingWebm(false);
    setExportStatus("Exported .webm");
    window.setTimeout(() => setExportStatus(null), 2500);
  };

  const sceneReactions = reactions.filter((r) => r.sceneId === activeScene._id);
  const fireCount = sceneReactions.filter((r) => r.kind === "fire").length;
  const questionCount = sceneReactions.filter((r) => r.kind === "question").length;
  const proofCount = sceneReactions.filter((r) => r.kind === "proof").length;

  const progressPct = Math.min(
    100,
    Math.round((elapsedMs / sceneDurationMs) * 100),
  );

  return (
    <div className="rounded-2xl border border-zinc-800 bg-zinc-950 overflow-hidden shadow-xl">
      {/* Stage Canvas */}
      <div className="relative aspect-video w-full bg-gradient-to-br from-zinc-900 via-zinc-950 to-slate-950 p-5 sm:p-7 flex flex-col justify-between">
        {/* Top stage bar */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span
              className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${BEAT_COLORS[activeScene.beatType]}`}
            >
              {activeScene.beatType}
            </span>
            <span className="text-xs font-medium text-zinc-400">
              Scene {selectedSceneIndex + 1} of {scenes.length}
            </span>
          </div>

          <span className="rounded-full border border-zinc-800 bg-zinc-900/80 px-2.5 py-0.5 text-[11px] text-zinc-300">
            {activeScene.presenterMode === "hedra"
              ? "Hedra AI Video"
              : activeScene.presenterMode === "uploaded"
                ? "Uploaded Clip"
                : "Studio Presenter Preview"}
          </span>
        </div>

        {/* Center media or animated presenter + slide */}
        {hasVideo && activeScene.videoUrl ? (
          <div className="relative my-3 flex-1 overflow-hidden rounded-xl border border-zinc-800 bg-black">
            <video
              ref={videoRef}
              src={activeScene.videoUrl}
              className="h-full w-full object-contain"
              onTimeUpdate={(e) =>
                setPlaybackProgress({
                  sceneId: activeSceneId,
                  ms: e.currentTarget.currentTime * 1000,
                })
              }
              onEnded={() => {
                if (playAllReel && selectedSceneIndex < scenes.length - 1) {
                  onSelectSceneIndex(selectedSceneIndex + 1);
                } else {
                  setIsPlaying(false);
                }
              }}
            />
          </div>
        ) : (
          <div className="my-3 grid flex-1 grid-cols-1 md:grid-cols-12 gap-4 items-center">
            {/* Slide Content */}
            <div className="md:col-span-8 flex flex-col justify-center space-y-3 rounded-xl border border-zinc-800/80 bg-zinc-900/50 p-4 sm:p-5">
              <h3 className="text-lg sm:text-xl font-bold text-white">
                {activeScene.title}
              </h3>
              <ul className="space-y-1.5 text-xs sm:text-sm text-zinc-300">
                {activeScene.keyPoints.map((kp, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-orange-400" />
                    <span>{kp}</span>
                  </li>
                ))}
              </ul>
              <div className="pt-1 text-[11px] text-zinc-500">
                Visual cue: {activeScene.visualCue}
              </div>
            </div>

            {/* AI Presenter Stage Avatar */}
            <div className="md:col-span-4 flex flex-col items-center justify-center rounded-xl border border-zinc-800/80 bg-zinc-900/70 p-4 text-center">
              <div
                className={`relative flex h-20 w-20 items-center justify-center overflow-hidden rounded-full border-2 transition ${
                  isPlaying
                    ? "border-orange-400 shadow-[0_0_24px_rgba(249,115,22,0.45)]"
                    : "border-zinc-700"
                }`}
              >
                {activeScene.portraitUrl ? (
                  <img
                    src={activeScene.portraitUrl}
                    alt={presenterName}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-orange-500/30 to-cyan-500/30 text-xl font-bold text-white">
                    {presenterName
                      .split(" ")
                      .map((part) => part[0])
                      .join("")
                      .slice(0, 2)}
                  </div>
                )}
              </div>
              <div className="mt-2.5 text-xs font-semibold text-zinc-100">
                {presenterName}
              </div>
              <div className="text-[11px] text-zinc-400">
                {presenterPersona}
              </div>

              {/* Audio waveform bars */}
              <div className="mt-3 flex h-5 items-end gap-1">
                {[0, 1, 2, 3, 4].map((bar) => (
                  <span
                    key={bar}
                    style={{
                      animationDelay: `${bar * 120}ms`,
                      animationPlayState: isPlaying ? "running" : "paused",
                    }}
                    className={`w-1 rounded-full bg-orange-400 ${
                      isPlaying ? "eq-bar h-5" : "h-1.5 opacity-40"
                    }`}
                  />
                ))}
              </div>

              {hasAudio && activeScene.audioUrl && (
                <audio
                  ref={audioRef}
                  src={activeScene.audioUrl}
                  onTimeUpdate={(e) =>
                    setPlaybackProgress({
                      sceneId: activeSceneId,
                      ms: e.currentTarget.currentTime * 1000,
                    })
                  }
                  onEnded={() => {
                    if (playAllReel && selectedSceneIndex < scenes.length - 1) {
                      onSelectSceneIndex(selectedSceneIndex + 1);
                    } else {
                      setIsPlaying(false);
                    }
                  }}
                />
              )}
            </div>
          </div>
        )}

        {/* Live Synced Caption Overlay */}
        <div className="rounded-lg bg-black/75 px-3.5 py-2 text-center backdrop-blur">
          <p className="text-xs sm:text-sm font-medium text-zinc-100">
            {activeCaption ? activeCaption.text : activeScene.script}
          </p>
        </div>
      </div>

      {/* Scrubber & Playback Controls */}
      <div className="border-t border-zinc-800 bg-zinc-900/70 px-4 py-3 space-y-2.5">
        <div className="relative h-2 w-full overflow-hidden rounded-full bg-zinc-800">
          <div
            className="h-full bg-orange-500 transition-all duration-100"
            style={{ width: `${progressPct}%` }}
          />
          {sceneReactions.map((r) => {
            const leftPct = Math.min(
              98,
              Math.max(2, (r.timestampMs / sceneDurationMs) * 100),
            );
            return (
              <span
                key={r._id}
                title={`${r.author}: ${r.kind} at ${(r.timestampMs / 1000).toFixed(1)}s`}
                style={{ left: `${leftPct}%` }}
                className={`absolute top-0 h-2 w-1.5 -translate-x-1/2 rounded-full ${
                  r.kind === "fire"
                    ? "bg-amber-300"
                    : r.kind === "question"
                      ? "bg-cyan-300"
                      : "bg-emerald-300"
                }`}
              />
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                onSelectSceneIndex(Math.max(0, selectedSceneIndex - 1))
              }
              disabled={selectedSceneIndex === 0}
              className="rounded-lg border border-zinc-800 bg-zinc-900 p-2 text-zinc-300 hover:bg-zinc-800 disabled:opacity-40"
              title="Previous scene"
            >
              <SkipBack className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                if (!isPlaying && elapsedMs >= sceneDurationMs) {
                  setPlaybackProgress({ sceneId: activeSceneId, ms: 0 });
                }
                setIsPlaying((prev) => !prev);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-orange-500 px-3.5 py-2 text-xs font-semibold text-zinc-950 hover:bg-orange-400"
            >
              {isPlaying ? (
                <>
                  <Pause className="h-3.5 w-3.5" />
                  Pause
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5" />
                  {playAllReel ? "Play Pitch" : "Play Scene"}
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() =>
                onSelectSceneIndex(
                  Math.min(scenes.length - 1, selectedSceneIndex + 1),
                )
              }
              disabled={selectedSceneIndex === scenes.length - 1}
              className="rounded-lg border border-zinc-800 bg-zinc-900 p-2 text-zinc-300 hover:bg-zinc-800 disabled:opacity-40"
              title="Next scene"
            >
              <SkipForward className="h-4 w-4" />
            </button>

            <span className="ml-1 font-mono text-xs text-zinc-400">
              {(elapsedMs / 1000).toFixed(1)}s /{" "}
              {(sceneDurationMs / 1000).toFixed(0)}s
            </span>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <label className="inline-flex items-center gap-1.5 text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={playAllReel}
                onChange={(e) => setPlayAllReel(e.target.checked)}
                className="accent-orange-500"
              />
              Auto-advance reel
            </label>

            {!hasVideo && !hasAudio && (
              <button
                type="button"
                onClick={() => setVoiceEnabled((prev) => !prev)}
                className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-zinc-300 hover:bg-zinc-800"
                title="Toggle browser preview voice"
              >
                {voiceEnabled ? (
                  <Volume2 className="h-3.5 w-3.5 text-orange-400" />
                ) : (
                  <VolumeX className="h-3.5 w-3.5 text-zinc-500" />
                )}
                Voice
              </button>
            )}

            {activeScene.vttCaptions && (
              <button
                type="button"
                onClick={downloadVtt}
                className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-zinc-300 hover:bg-zinc-800"
              >
                <Download className="h-3.5 w-3.5" />
                .VTT
              </button>
            )}

            <button
              type="button"
              onClick={() => void exportSceneWebm()}
              disabled={exportingWebm}
              className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-zinc-300 hover:bg-zinc-800 disabled:opacity-60"
              title="Render scene slide + presenter + captions to a downloadable .webm video"
            >
              {exportingWebm ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-orange-400" />
              ) : (
                <Film className="h-3.5 w-3.5 text-orange-400" />
              )}
              {exportStatus ?? "Export .webm"}
            </button>
          </div>
        </div>

        {/* Live Audience Reaction Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-800/80 pt-2.5">
          <span className="text-[11px] text-zinc-400">
            Live Audience Pulse (pins at {(elapsedMs / 1000).toFixed(1)}s):
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                void onSendReaction(activeScene._id, "fire", elapsedMs)
              }
              className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[11px] font-medium text-amber-200 hover:bg-amber-500/20"
            >
              <Flame className="h-3 w-3" />
              Strong Hook ({fireCount})
            </button>
            <button
              type="button"
              onClick={() =>
                void onSendReaction(activeScene._id, "question", elapsedMs)
              }
              className="inline-flex items-center gap-1 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1 text-[11px] font-medium text-cyan-200 hover:bg-cyan-500/20"
            >
              <HelpCircle className="h-3 w-3" />
              Clarify ({questionCount})
            </button>
            <button
              type="button"
              onClick={() =>
                void onSendReaction(activeScene._id, "proof", elapsedMs)
              }
              className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-200 hover:bg-emerald-500/20"
            >
              <ShieldCheck className="h-3 w-3" />
              Proof ({proofCount})
            </button>
          </div>
        </div>

        {/* Clickable Caption Timeline */}
        {activeScene.captions && activeScene.captions.length > 0 && (
          <div className="border-t border-zinc-800/80 pt-2.5">
            <div className="mb-1.5 flex items-center justify-between text-[11px] text-zinc-400">
              <span>
                Synced Transcript (
                {activeScene.captionSource === "assemblyai"
                  ? "AssemblyAI"
                  : "Script-timed"}
                )
              </span>
              <span>Click any cue to seek</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {activeScene.captions.map((cap, idx) => {
                const isActive =
                  elapsedMs >= cap.startMs && elapsedMs <= cap.endMs;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => seekToMs(cap.startMs)}
                    className={`rounded-lg border px-2 py-1 text-left text-[11px] transition ${
                      isActive
                        ? "border-orange-500/60 bg-orange-500/15 text-orange-200"
                        : "border-zinc-800 bg-zinc-900 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
                    }`}
                  >
                    <span className="mr-1 font-mono text-[10px] text-zinc-500">
                      {(cap.startMs / 1000).toFixed(1)}s
                    </span>
                    {cap.text}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
