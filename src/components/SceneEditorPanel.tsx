import { useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Captions,
  Check,
  ImagePlus,
  Loader2,
  MessageSquare,
  Mic,
  ShieldCheck,
  Square,
  Trash2,
  Upload,
  Video,
} from "lucide-react";
import type { Id } from "../../convex/_generated/dataModel";
import type { StudioScene } from "./PresenterPlayer";

export interface SceneComment {
  _id: Id<"comments">;
  sceneId: Id<"scenes">;
  author: string;
  body: string;
  resolved: boolean;
  createdAt: number;
}

export function SceneEditorPanel({
  scene,
  index,
  totalScenes,
  comments,
  collaboratorName,
  onSaveScene,
  onMoveScene,
  onDeleteScene,
  onGeneratePresenter,
  onTranscribeScene,
  onUploadMedia,
  onAddComment,
  onToggleCommentResolved,
}: {
  scene: StudioScene;
  index: number;
  totalScenes: number;
  comments: SceneComment[];
  collaboratorName: string;
  onSaveScene: (args: {
    sceneId: Id<"scenes">;
    title: string;
    beatType: StudioScene["beatType"];
    script: string;
    visualCue: string;
    keyPoints: string[];
    durationSec: number;
  }) => Promise<void>;
  onMoveScene: (sceneId: Id<"scenes">, direction: "up" | "down") => Promise<void>;
  onDeleteScene: (sceneId: Id<"scenes">) => Promise<void>;
  onGeneratePresenter: (sceneId: Id<"scenes">) => Promise<void>;
  onTranscribeScene: (sceneId: Id<"scenes">) => Promise<void>;
  onUploadMedia: (
    sceneId: Id<"scenes">,
    kind: "portrait" | "audio" | "video",
    file: Blob,
  ) => Promise<void>;
  onAddComment: (sceneId: Id<"scenes">, body: string) => Promise<void>;
  onToggleCommentResolved: (commentId: Id<"comments">) => Promise<void>;
}) {
  const [title, setTitle] = useState(scene.title);
  const [beatType, setBeatType] = useState<StudioScene["beatType"]>(
    scene.beatType,
  );
  const [script, setScript] = useState(scene.script);
  const [visualCue, setVisualCue] = useState(scene.visualCue);
  const [keyPointsText, setKeyPointsText] = useState(
    scene.keyPoints.join("\n"),
  );
  const [durationSec, setDurationSec] = useState(scene.durationSec);
  const [saving, setSaving] = useState(false);
  const [commentBody, setCommentBody] = useState("");
  const [isRecording, setIsRecording] = useState(false);
  const [uploadingKind, setUploadingKind] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSaveScene({
        sceneId: scene._id,
        title,
        beatType,
        script,
        visualCue,
        keyPoints: keyPointsText
          .split(/\r?\n/)
          .map((line) => line.trim())
          .filter(Boolean),
        durationSec,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleFileChange = async (
    kind: "portrait" | "audio" | "video",
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploadingKind(kind);
    try {
      await onUploadMedia(scene._id, kind, file);
    } finally {
      setUploadingKind(null);
    }
  };

  const toggleRecording = async () => {
    if (isRecording && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      return;
    }
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const recorder = new MediaRecorder(stream);
    audioChunksRef.current = [];
    recorder.ondataavailable = (ev) => {
      if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
    };
    recorder.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      const blob = new Blob(audioChunksRef.current, { type: "audio/webm" });
      setUploadingKind("audio");
      void onUploadMedia(scene._id, "audio", blob).finally(() =>
        setUploadingKind(null),
      );
    };
    mediaRecorderRef.current = recorder;
    recorder.start();
    setIsRecording(true);
  };

  return (
    <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-5 space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
            Scene {index + 1} Editor
          </span>
          <span className="rounded-full bg-zinc-900 px-2.5 py-0.5 text-[11px] text-zinc-400">
            {scene.presenterStatus === "generating"
              ? "Rendering presenter..."
              : scene.presenterStatus === "ready"
                ? "Presenter ready"
                : scene.presenterStatus === "error"
                  ? "Presenter error"
                  : "Script draft"}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => void onMoveScene(scene._id, "up")}
            disabled={index === 0}
            className="rounded-lg border border-zinc-800 bg-zinc-900 p-1.5 text-zinc-300 hover:bg-zinc-800 disabled:opacity-40"
            title="Move scene up"
          >
            <ArrowUp className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => void onMoveScene(scene._id, "down")}
            disabled={index === totalScenes - 1}
            className="rounded-lg border border-zinc-800 bg-zinc-900 p-1.5 text-zinc-300 hover:bg-zinc-800 disabled:opacity-40"
            title="Move scene down"
          >
            <ArrowDown className="h-3.5 w-3.5" />
          </button>
          {totalScenes > 1 && (
            <button
              type="button"
              onClick={() => void onDeleteScene(scene._id)}
              className="rounded-lg border border-zinc-800 bg-zinc-900 p-1.5 text-rose-400 hover:bg-rose-500/10"
              title="Delete scene"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Partner Pipeline Actions */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => void onGeneratePresenter(scene._id)}
          disabled={scene.presenterStatus === "generating"}
          className="inline-flex items-center gap-1.5 rounded-xl bg-orange-500 px-3.5 py-2 text-xs font-semibold text-zinc-950 hover:bg-orange-400 disabled:opacity-60"
        >
          {scene.presenterStatus === "generating" ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Video className="h-3.5 w-3.5" />
          )}
          Generate Presenter (Hedra)
        </button>

        <button
          type="button"
          onClick={() => void onTranscribeScene(scene._id)}
          disabled={scene.captionStatus === "transcribing"}
          className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-800 disabled:opacity-60"
        >
          {scene.captionStatus === "transcribing" ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Captions className="h-3.5 w-3.5 text-cyan-400" />
          )}
          Sync Captions (AssemblyAI)
        </button>

        <button
          type="button"
          onClick={() => void toggleRecording()}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium ${
            isRecording
              ? "border-rose-500 bg-rose-500/20 text-rose-200"
              : "border-zinc-800 bg-zinc-900 text-zinc-300 hover:bg-zinc-800"
          }`}
        >
          {isRecording ? (
            <>
              <Square className="h-3.5 w-3.5" />
              Stop Mic
            </>
          ) : (
            <>
              <Mic className="h-3.5 w-3.5 text-emerald-400" />
              Record Voice
            </>
          )}
        </button>

        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs font-medium text-zinc-300 hover:bg-zinc-800">
          <ImagePlus className="h-3.5 w-3.5 text-violet-400" />
          {uploadingKind === "portrait" ? "Uploading..." : "Portrait"}
          <input
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => void handleFileChange("portrait", e)}
          />
        </label>

        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs font-medium text-zinc-300 hover:bg-zinc-800">
          <Upload className="h-3.5 w-3.5 text-amber-400" />
          {uploadingKind === "video" ? "Uploading..." : "Upload Clip"}
          <input
            type="file"
            accept="video/*,audio/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              const kind = file.type.startsWith("audio/") ? "audio" : "video";
              void handleFileChange(kind, e);
            }}
          />
        </label>
      </div>

      {(scene.presenterMessage || scene.captionMessage) && (
        <div className="space-y-1 rounded-xl border border-zinc-800/80 bg-zinc-900/50 px-3 py-2 text-[11px] text-zinc-400">
          {scene.presenterMessage && <div>Presenter: {scene.presenterMessage}</div>}
          {scene.captionMessage && <div>Captions: {scene.captionMessage}</div>}
        </div>
      )}

      {/* Form fields */}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
        <div className="sm:col-span-6">
          <label className="block text-xs text-zinc-400">Scene Title</label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="mt-1 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-white focus:border-orange-500 focus:outline-none"
          />
        </div>
        <div className="sm:col-span-4">
          <label className="block text-xs text-zinc-400">Beat</label>
          <select
            value={beatType}
            onChange={(e) =>
              setBeatType(e.target.value as StudioScene["beatType"])
            }
            className="mt-1 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-white focus:border-orange-500 focus:outline-none"
          >
            <option value="hook">Hook</option>
            <option value="problem">Problem</option>
            <option value="solution">Solution</option>
            <option value="proof">Proof</option>
            <option value="cta">CTA</option>
          </select>
        </div>
        <div className="sm:col-span-2">
          <label className="block text-xs text-zinc-400">Sec</label>
          <input
            type="number"
            min={4}
            max={90}
            value={durationSec}
            onChange={(e) => setDurationSec(Number(e.target.value))}
            className="mt-1 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-white focus:border-orange-500 focus:outline-none"
          />
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between">
          <label className="block text-xs text-zinc-400">
            Presenter Spoken Script
          </label>
          <span className="text-[11px] text-zinc-500">
            {script.trim().split(/\s+/).filter(Boolean).length} words (~
            {Math.max(
              5,
              Math.round(
                (script.trim().split(/\s+/).filter(Boolean).length / 145) * 60,
              ),
            )}
            s at 145 wpm)
          </span>
        </div>
        <textarea
          rows={3}
          value={script}
          onChange={(e) => setScript(e.target.value)}
          className="mt-1 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-white focus:border-orange-500 focus:outline-none"
        />
      </div>

      {/* Deterministic Source-Grounding Check */}
      {scene.groundingClaims && scene.groundingClaims.length > 0 && (
        <div className="rounded-xl border border-zinc-800/80 bg-zinc-900/40 p-3 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-1.5 font-medium text-zinc-200">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
              Deterministic Claim Grounding
            </span>
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                (scene.groundingScore ?? 0) >= 80
                  ? "bg-emerald-500/15 text-emerald-300"
                  : (scene.groundingScore ?? 0) >= 50
                    ? "bg-amber-500/15 text-amber-300"
                    : "bg-rose-500/15 text-rose-300"
              }`}
            >
              {scene.groundingScore ?? 0}% verified vs source
            </span>
          </div>
          <div className="space-y-1.5">
            {scene.groundingClaims.map((claim, idx) => (
              <div
                key={idx}
                className={`rounded-lg border px-2.5 py-1.5 text-[11px] ${
                  claim.verified
                    ? "border-emerald-500/20 bg-emerald-500/5 text-zinc-300"
                    : "border-amber-500/30 bg-amber-500/10 text-amber-200"
                }`}
              >
                <div className="flex items-start gap-1.5">
                  {claim.verified ? (
                    <Check className="mt-0.5 h-3 w-3 shrink-0 text-emerald-400" />
                  ) : (
                    <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0 text-amber-400" />
                  )}
                  <div>
                    <div>{claim.sentence}</div>
                    <div className="mt-0.5 text-[10px] text-zinc-400">
                      {claim.reason}
                      {claim.matchedQuote ? ` — “${claim.matchedQuote}”` : ""}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-xs text-zinc-400">
            Slide Bullet Points (one per line)
          </label>
          <textarea
            rows={3}
            value={keyPointsText}
            onChange={(e) => setKeyPointsText(e.target.value)}
            className="mt-1 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-200 focus:border-orange-500 focus:outline-none"
          />
        </div>
        <div>
          <label className="block text-xs text-zinc-400">Visual Cue</label>
          <textarea
            rows={3}
            value={visualCue}
            onChange={(e) => setVisualCue(e.target.value)}
            className="mt-1 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-200 focus:border-orange-500 focus:outline-none"
          />
        </div>
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => void handleSave()}
          disabled={saving}
          className="rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-2 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-50"
        >
          {saving ? "Saving..." : "Save Scene Changes"}
        </button>
      </div>

      {/* Realtime Team Comments */}
      <div className="border-t border-zinc-800 pt-4">
        <div className="flex items-center gap-2 text-xs font-semibold text-zinc-300">
          <MessageSquare className="h-3.5 w-3.5 text-orange-400" />
          Live Scene Review ({comments.length})
        </div>

        <div className="mt-2.5 space-y-2 max-h-44 overflow-y-auto">
          {comments.length === 0 ? (
            <p className="text-xs text-zinc-500">
              No comments on this scene yet. Share the room link to review
              together in realtime.
            </p>
          ) : (
            comments.map((comment) => (
              <div
                key={comment._id}
                className={`flex items-start justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${
                  comment.resolved
                    ? "border-zinc-800/50 bg-zinc-900/30 text-zinc-500 line-through"
                    : "border-zinc-800 bg-zinc-900/80 text-zinc-200"
                }`}
              >
                <div>
                  <span className="font-semibold text-orange-300">
                    {comment.author}:{" "}
                  </span>
                  <span>{comment.body}</span>
                </div>
                <button
                  type="button"
                  onClick={() => void onToggleCommentResolved(comment._id)}
                  className="shrink-0 rounded-md p-1 text-zinc-400 hover:bg-zinc-800 hover:text-emerald-300"
                  title={comment.resolved ? "Reopen" : "Resolve"}
                >
                  <Check className="h-3.5 w-3.5" />
                </button>
              </div>
            ))
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!commentBody.trim()) return;
            const text = commentBody;
            setCommentBody("");
            void onAddComment(scene._id, text);
          }}
          className="mt-2.5 flex gap-2"
        >
          <input
            type="text"
            value={commentBody}
            onChange={(e) => setCommentBody(e.target.value)}
            placeholder={`Comment as ${collaboratorName}...`}
            className="flex-1 rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs text-white placeholder-zinc-500 focus:border-orange-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={!commentBody.trim()}
            className="rounded-xl bg-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-700 disabled:opacity-40"
          >
            Post
          </button>
        </form>
      </div>
    </div>
  );
}
