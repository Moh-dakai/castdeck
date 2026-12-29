import { useEffect, useMemo, useState } from "react";
import { useAction, useMutation, useQuery } from "convex/react";
import usePresence from "@convex-dev/presence/react";
import {
  Check,
  Clapperboard,
  Clock,
  Copy,
  ExternalLink,
  FileDown,
  Loader2,
  Pencil,
  Plus,
  Scissors,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
  Video,
  X,
} from "lucide-react";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { PartnerStatusBar } from "./components/PartnerStatusBar";
import { UrlIntakeHero } from "./components/UrlIntakeHero";
import {
  PresenterPlayer,
  type StudioScene,
  type TimelineReaction,
} from "./components/PresenterPlayer";
import { SceneEditorPanel } from "./components/SceneEditorPanel";

function readDeckParam(): Id<"decks"> | null {
  if (typeof window === "undefined") return null;
  const val = new URLSearchParams(window.location.search).get("deck");
  return val ? (val as Id<"decks">) : null;
}

function RoomPresenceBadge({
  roomId,
  userId,
}: {
  roomId: string;
  userId: string;
}) {
  const presenceState = usePresence(api.presence, roomId, userId);
  const onlineUsers = (presenceState ?? []).filter((entry) => entry.online);

  return (
    <div
      className="hidden md:flex items-center gap-1.5 rounded-full border border-zinc-800 bg-zinc-900/80 px-3 py-1 text-xs text-zinc-300"
      title={
        onlineUsers.length > 0
          ? `Online in room: ${onlineUsers.map((u) => u.userId).join(", ")}`
          : "Connecting to presence..."
      }
    >
      <Users className="h-3.5 w-3.5 text-emerald-400" />
      <span>{Math.max(1, onlineUsers.length)} live</span>
    </div>
  );
}

export default function App() {
  const partnerStatus = useQuery(api.decks.getPartnerStatus);
  const decks = useQuery(api.decks.listDecks);

  const [selectedDeckId, setSelectedDeckId] = useState<Id<"decks"> | null>(() =>
    readDeckParam(),
  );
  const [showNewDeckForm, setShowNewDeckForm] = useState(false);
  const [selectedSceneIndex, setSelectedSceneIndex] = useState(0);
  const [collaboratorName, setCollaboratorName] = useState(
    () => `Director ${Math.floor(100 + Math.random() * 900)}`,
  );
  const [isBuildingDeck, setIsBuildingDeck] = useState(false);
  const [buildError, setBuildError] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [batchGenerating, setBatchGenerating] = useState(false);
  const [editingDeckMeta, setEditingDeckMeta] = useState(false);
  const [draftTitle, setDraftTitle] = useState("");
  const [draftTagline, setDraftTagline] = useState("");
  const [draftPresenterName, setDraftPresenterName] = useState("");
  const [draftPresenterPersona, setDraftPresenterPersona] = useState("");

  const ingestUrlAndBuildDeck = useAction(api.pipeline.ingestUrlAndBuildDeck);
  const generateScenePresenter = useAction(api.pipeline.generateScenePresenter);
  const transcribeSceneAudio = useAction(api.pipeline.transcribeSceneAudio);

  const createSampleDeck = useMutation(api.decks.createSampleDeck);
  const updateDeckMeta = useMutation(api.decks.updateDeckMeta);
  const updateTargetDuration = useMutation(api.decks.updateTargetDuration);
  const fitDeckToBudget = useMutation(api.decks.fitDeckToBudget);
  const deleteDeck = useMutation(api.decks.deleteDeck);
  const sendReaction = useMutation(api.reactions.sendReaction);
  const updateSceneContent = useMutation(api.scenes.updateSceneContent);
  const addScene = useMutation(api.scenes.addScene);
  const moveScene = useMutation(api.scenes.moveScene);
  const deleteScene = useMutation(api.scenes.deleteScene);
  const generateUploadUrl = useMutation(api.scenes.generateUploadUrl);
  const attachUploadedMedia = useMutation(api.scenes.attachUploadedMedia);
  const addComment = useMutation(api.comments.addComment);
  const toggleCommentResolved = useMutation(api.comments.toggleResolved);

  const effectiveDeckId = showNewDeckForm
    ? null
    : (selectedDeckId ?? decks?.[0]?._id ?? null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    if (effectiveDeckId) {
      url.searchParams.set("deck", effectiveDeckId);
    } else {
      url.searchParams.delete("deck");
    }
    window.history.replaceState({}, "", url.toString());
  }, [effectiveDeckId]);

  const workspace = useQuery(
    api.decks.getDeckWorkspace,
    effectiveDeckId ? { deckId: effectiveDeckId } : "skip",
  );

  const scenes: StudioScene[] = useMemo(
    () => (workspace?.scenes ?? []) as StudioScene[],
    [workspace?.scenes],
  );

  const safeSceneIndex =
    scenes.length > 0 ? Math.min(selectedSceneIndex, scenes.length - 1) : 0;

  const activeScene = scenes[safeSceneIndex];
  const activeSceneComments = useMemo(
    () =>
      (workspace?.comments ?? []).filter(
        (c) => activeScene && c.sceneId === activeScene._id,
      ),
    [workspace?.comments, activeScene],
  );

  const reactions = (workspace?.reactions ?? []) as TimelineReaction[];
  const totalDurationSec = scenes.reduce((sum, s) => sum + s.durationSec, 0);
  const targetDurationSec = workspace?.deck.targetDurationSec ?? 60;
  const avgGroundingScore =
    scenes.length > 0
      ? Math.round(
          scenes.reduce((sum, s) => sum + (s.groundingScore ?? 100), 0) /
            scenes.length,
        )
      : 100;

  const handleGenerateDeck = async (params: {
    sourceUrl: string;
    pitchStyle: "founder-launch" | "developer-demo" | "investor-hook";
    presenterName: string;
    presenterPersona: string;
    sceneCount: number;
  }) => {
    setIsBuildingDeck(true);
    setBuildError(null);
    try {
      const deckId = await ingestUrlAndBuildDeck(params);
      setSelectedDeckId(deckId);
      setSelectedSceneIndex(0);
      setShowNewDeckForm(false);
    } catch (err) {
      setBuildError(
        err instanceof Error ? err.message : "Failed to build deck from URL",
      );
    } finally {
      setIsBuildingDeck(false);
    }
  };

  const handleLoadSample = async () => {
    setIsBuildingDeck(true);
    setBuildError(null);
    try {
      const deckId = await createSampleDeck();
      setSelectedDeckId(deckId);
      setSelectedSceneIndex(0);
      setShowNewDeckForm(false);
    } finally {
      setIsBuildingDeck(false);
    }
  };

  const handleUploadMedia = async (
    sceneId: Id<"scenes">,
    kind: "portrait" | "audio" | "video",
    file: Blob,
  ) => {
    const uploadUrl = await generateUploadUrl();
    const res = await fetch(uploadUrl, {
      method: "POST",
      headers: { "Content-Type": file.type || "application/octet-stream" },
      body: file,
    });
    if (!res.ok) {
      throw new Error("Upload to Convex Storage failed");
    }
    const { storageId } = (await res.json()) as { storageId: Id<"_storage"> };
    await attachUploadedMedia({ sceneId, kind, storageId });
  };

  const handleGenerateAllPresenters = async () => {
    if (!scenes.length) return;
    setBatchGenerating(true);
    try {
      for (const scene of scenes) {
        await generateScenePresenter({ sceneId: scene._id });
      }
    } finally {
      setBatchGenerating(false);
    }
  };

  const handleCopyRoomLink = async () => {
    if (typeof window === "undefined") return;
    await navigator.clipboard.writeText(window.location.href);
    setCopiedLink(true);
    window.setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleExportMarkdown = () => {
    if (!workspace?.deck) return;
    const lines = [
      `# ${workspace.deck.title}`,
      `> ${workspace.deck.tagline}`,
      "",
      `- Source URL: ${workspace.deck.sourceUrl}`,
      `- Presenter: ${workspace.deck.presenterName} (${workspace.deck.presenterPersona})`,
      "",
      ...scenes.flatMap((s, i) => [
        `## Scene ${i + 1}: ${s.title} (${s.beatType.toUpperCase()} — ${s.durationSec}s)`,
        `**Script:** ${s.script}`,
        `**Visual Cue:** ${s.visualCue}`,
        ...s.keyPoints.map((kp) => `- ${kp}`),
        "",
      ]),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${workspace.deck.title.toLowerCase().replace(/\s+/g, "-")}-pitch-script.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const roomId = effectiveDeckId ? `deck:${effectiveDeckId}` : "lobby";

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col">
      {/* Top Studio Navbar */}
      <header className="sticky top-0 z-30 border-b border-zinc-800/90 bg-zinc-950/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 to-amber-500 text-zinc-950 shadow-lg shadow-orange-500/20">
              <Clapperboard className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold tracking-tight text-white">
                  CastDeck
                </span>
                <span className="rounded-md bg-zinc-900 px-1.5 py-0.5 text-[10px] font-medium text-orange-300 border border-orange-500/20">
                  Pitch Studio
                </span>
              </div>
              <p className="hidden sm:block text-[11px] text-zinc-400">
                URL-to-Presenter Storyboard & Reel
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <PartnerStatusBar
              status={partnerStatus}
              aiSource={workspace?.deck.aiSource}
              aiModel={workspace?.deck.aiModel}
            />

            <RoomPresenceBadge roomId={roomId} userId={collaboratorName} />

            <input
              type="text"
              value={collaboratorName}
              onChange={(e) => setCollaboratorName(e.target.value)}
              aria-label="Your studio handle"
              className="hidden lg:block w-32 rounded-full border border-zinc-800 bg-zinc-900 px-3 py-1 text-xs text-zinc-200 focus:border-orange-500 focus:outline-none"
            />

            {effectiveDeckId && (
              <button
                type="button"
                onClick={() => void handleCopyRoomLink()}
                className="inline-flex items-center gap-1.5 rounded-full border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
              >
                {copiedLink ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Share
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowNewDeckForm(true)}
              className="inline-flex items-center gap-1.5 rounded-full bg-orange-500 px-3.5 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-orange-400"
            >
              <Plus className="h-3.5 w-3.5" />
              New URL Pitch
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col lg:flex-row gap-6 px-4 py-6">
        {/* Sidebar: Pitch Decks */}
        <aside className="w-full lg:w-64 shrink-0 space-y-3">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Pitch Decks ({decks?.length ?? 0})
            </span>
          </div>

          <div className="space-y-2">
            {decks === undefined ? (
              <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-4 text-xs text-zinc-500">
                Loading decks...
              </div>
            ) : decks.length === 0 ? (
              <div className="rounded-xl border border-dashed border-zinc-800 p-4 text-xs text-zinc-500">
                No decks yet. Paste a product URL or load the sample deck to
                begin.
              </div>
            ) : (
              decks.map((deck) => {
                const active =
                  !showNewDeckForm && effectiveDeckId === deck._id;
                return (
                  <div
                    key={deck._id}
                    className={`group flex items-start justify-between gap-2 rounded-xl border p-3 transition cursor-pointer ${
                      active
                        ? "border-orange-500/60 bg-orange-500/10"
                        : "border-zinc-800/80 bg-zinc-900/40 hover:border-zinc-700 hover:bg-zinc-900"
                    }`}
                    onClick={() => {
                      setSelectedDeckId(deck._id);
                      setShowNewDeckForm(false);
                      setSelectedSceneIndex(0);
                    }}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-semibold text-zinc-100">
                        {deck.title}
                      </div>
                      <div className="truncate text-[11px] text-zinc-400">
                        {deck.sourceUrl.replace(/^https?:\/\//, "")}
                      </div>
                      <div className="mt-1.5 flex items-center gap-1.5 text-[10px]">
                        <span
                          className={`rounded-full px-2 py-0.5 font-medium ${
                            deck.status === "ready"
                              ? "bg-emerald-500/15 text-emerald-300"
                              : deck.status === "error"
                                ? "bg-rose-500/15 text-rose-300"
                                : "bg-amber-500/15 text-amber-300"
                          }`}
                        >
                          {deck.status}
                        </span>
                        <span className="text-zinc-500">
                          {deck.presenterName.split(" ")[0]}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void deleteDeck({ deckId: deck._id }).then(() => {
                          if (selectedDeckId === deck._id) {
                            setSelectedDeckId(null);
                          }
                        });
                      }}
                      className="opacity-0 group-hover:opacity-100 rounded-md p-1 text-zinc-500 hover:bg-zinc-800 hover:text-rose-400 transition"
                      title="Delete deck"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </aside>

        {/* Studio Workspace */}
        <main className="min-w-0 flex-1">
          {showNewDeckForm || !effectiveDeckId || workspace === null ? (
            <UrlIntakeHero
              onGenerate={handleGenerateDeck}
              onLoadSample={handleLoadSample}
              isSubmitting={isBuildingDeck}
              error={buildError}
            />
          ) : workspace === undefined ? (
            <div className="flex h-64 items-center justify-center rounded-2xl border border-zinc-800 bg-zinc-950">
              <Loader2 className="h-6 w-6 animate-spin text-orange-400" />
            </div>
          ) : (
            <div className="space-y-5">
              {/* Deck Header */}
              <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-5 space-y-4">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h1 className="text-xl font-bold text-white">
                        {workspace.deck.title}
                      </h1>
                      <button
                        type="button"
                        onClick={() => {
                          setDraftTitle(workspace.deck.title);
                          setDraftTagline(workspace.deck.tagline);
                          setDraftPresenterName(workspace.deck.presenterName);
                          setDraftPresenterPersona(
                            workspace.deck.presenterPersona,
                          );
                          setEditingDeckMeta((prev) => !prev);
                        }}
                        className="rounded-full border border-zinc-800 bg-zinc-900 p-1 text-zinc-400 hover:text-white"
                        title="Edit deck title and presenter"
                      >
                        {editingDeckMeta ? (
                          <X className="h-3 w-3" />
                        ) : (
                          <Pencil className="h-3 w-3" />
                        )}
                      </button>
                      <a
                        href={workspace.deck.sourceUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-full border border-zinc-800 bg-zinc-900 px-2.5 py-0.5 text-[11px] text-zinc-300 hover:text-white"
                      >
                        Source
                        <ExternalLink className="h-3 w-3" />
                      </a>
                      {workspace.deck.scrapeSource && (
                        <span className="rounded-full bg-zinc-900 px-2 py-0.5 text-[10px] text-zinc-400 border border-zinc-800">
                          Scrape:{" "}
                          {workspace.deck.scrapeSource === "firecrawl"
                            ? "Firecrawl"
                            : "HTML fallback"}
                        </span>
                      )}
                      {workspace.deck.aiSource && (
                        <span className="rounded-full bg-zinc-900 px-2 py-0.5 text-[10px] text-zinc-400 border border-zinc-800">
                          Script:{" "}
                          {workspace.deck.aiSource === "convex-ai-gateway"
                            ? `AI Gateway (${workspace.deck.aiModel})`
                            : "Structured extractor"}
                        </span>
                      )}
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium border ${
                          avgGroundingScore >= 80
                            ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                            : "border-amber-500/30 bg-amber-500/10 text-amber-300"
                        }`}
                      >
                        <ShieldCheck className="h-3 w-3" />
                        {avgGroundingScore}% grounded
                      </span>
                    </div>
                    <p className="text-sm text-zinc-400">
                      {workspace.deck.tagline}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs">
                      <Clock className="h-3.5 w-3.5 text-zinc-400" />
                      <span
                        className={
                          totalDurationSec > targetDurationSec
                            ? "font-semibold text-amber-300"
                            : "text-zinc-200"
                        }
                      >
                        {totalDurationSec}s
                      </span>
                      <span className="text-zinc-500">/</span>
                      <select
                        value={targetDurationSec}
                        onChange={(e) =>
                          void updateTargetDuration({
                            deckId: workspace.deck._id,
                            targetDurationSec: Number(e.target.value),
                          })
                        }
                        aria-label="Pitch time budget"
                        className="bg-transparent text-zinc-300 focus:outline-none"
                      >
                        <option value={30} className="bg-zinc-900">
                          30s
                        </option>
                        <option value={45} className="bg-zinc-900">
                          45s
                        </option>
                        <option value={60} className="bg-zinc-900">
                          60s
                        </option>
                        <option value={90} className="bg-zinc-900">
                          90s
                        </option>
                        <option value={180} className="bg-zinc-900">
                          180s
                        </option>
                      </select>
                      {totalDurationSec > targetDurationSec && (
                        <button
                          type="button"
                          onClick={() =>
                            void fitDeckToBudget({
                              deckId: workspace.deck._id,
                              targetDurationSec,
                            })
                          }
                          className="ml-1 inline-flex items-center gap-1 rounded-lg bg-amber-500/20 px-2 py-0.5 text-[11px] font-medium text-amber-200 hover:bg-amber-500/30"
                        >
                          <Scissors className="h-3 w-3" />
                          Fit
                        </button>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => void handleGenerateAllPresenters()}
                      disabled={batchGenerating || scenes.length === 0}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-orange-500 px-3.5 py-2 text-xs font-semibold text-zinc-950 hover:bg-orange-400 disabled:opacity-50"
                    >
                      {batchGenerating ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Video className="h-3.5 w-3.5" />
                      )}
                      Render All Presenters
                    </button>
                    <button
                      type="button"
                      onClick={handleExportMarkdown}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
                    >
                      <FileDown className="h-3.5 w-3.5" />
                      Export Script
                    </button>
                  </div>
                </div>

                {editingDeckMeta && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void updateDeckMeta({
                        deckId: workspace.deck._id,
                        title: draftTitle,
                        tagline: draftTagline,
                        presenterName: draftPresenterName,
                        presenterPersona: draftPresenterPersona,
                      }).then(() => setEditingDeckMeta(false));
                    }}
                    className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 border-t border-zinc-800 pt-4"
                  >
                    <input
                      type="text"
                      value={draftTitle}
                      onChange={(e) => setDraftTitle(e.target.value)}
                      placeholder="Deck title"
                      className="rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-white focus:border-orange-500 focus:outline-none"
                    />
                    <input
                      type="text"
                      value={draftTagline}
                      onChange={(e) => setDraftTagline(e.target.value)}
                      placeholder="Tagline"
                      className="rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-white focus:border-orange-500 focus:outline-none"
                    />
                    <input
                      type="text"
                      value={draftPresenterName}
                      onChange={(e) => setDraftPresenterName(e.target.value)}
                      placeholder="Presenter name"
                      className="rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-white focus:border-orange-500 focus:outline-none"
                    />
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={draftPresenterPersona}
                        onChange={(e) =>
                          setDraftPresenterPersona(e.target.value)
                        }
                        placeholder="Presenter persona"
                        className="min-w-0 flex-1 rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-white focus:border-orange-500 focus:outline-none"
                      />
                      <button
                        type="submit"
                        className="rounded-xl bg-orange-500 px-3 py-2 text-xs font-semibold text-zinc-950 hover:bg-orange-400"
                      >
                        Save
                      </button>
                    </div>
                  </form>
                )}
              </div>

              {/* Pipeline Status Banner */}
              {(workspace.deck.status === "scraping" ||
                workspace.deck.status === "scripting") && (
                <div className="flex items-center gap-3 rounded-2xl border border-orange-500/30 bg-orange-500/10 px-4 py-3 text-sm text-orange-200">
                  <Loader2 className="h-4 w-4 animate-spin text-orange-400" />
                  <span>
                    {workspace.deck.statusMessage ||
                      "Running URL-to-Presenter pipeline..."}
                  </span>
                </div>
              )}

              {/* Player + Storyboard Strip + Scene Editor */}
              {scenes.length > 0 && (
                <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
                  <div className="xl:col-span-7 space-y-4">
                    <PresenterPlayer
                      deckTitle={workspace.deck.title}
                      presenterName={workspace.deck.presenterName}
                      presenterPersona={workspace.deck.presenterPersona}
                      scenes={scenes}
                      selectedSceneIndex={safeSceneIndex}
                      onSelectSceneIndex={setSelectedSceneIndex}
                      reactions={reactions}
                      onSendReaction={async (sceneId, kind, timestampMs) => {
                        await sendReaction({
                          deckId: workspace.deck._id,
                          sceneId,
                          kind,
                          timestampMs,
                          author: collaboratorName,
                        });
                      }}
                    />

                    {/* Scene Timeline Strip */}
                    <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                          <Sparkles className="h-3.5 w-3.5 text-orange-400" />
                          Storyboard Timeline ({scenes.length} scenes)
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            void addScene({
                              deckId: workspace.deck._id,
                              beatType: "proof",
                              title: `Scene ${scenes.length + 1}`,
                            }).then(() => setSelectedSceneIndex(scenes.length))
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Add Scene
                        </button>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        {scenes.map((scene, idx) => {
                          const isSelected = idx === safeSceneIndex;
                          return (
                            <button
                              key={scene._id}
                              type="button"
                              onClick={() => setSelectedSceneIndex(idx)}
                              className={`rounded-xl border p-3 text-left transition ${
                                isSelected
                                  ? "border-orange-500 bg-orange-500/10"
                                  : "border-zinc-800 bg-zinc-900/50 hover:border-zinc-700"
                              }`}
                            >
                              <div className="flex items-center justify-between text-[10px] uppercase tracking-wide text-zinc-400">
                                <span>
                                  {idx + 1}. {scene.beatType}
                                </span>
                                <span>{scene.durationSec}s</span>
                              </div>
                              <div className="mt-1 truncate text-xs font-semibold text-zinc-100">
                                {scene.title}
                              </div>
                              <div className="mt-1.5 flex items-center justify-between text-[10px] text-zinc-500">
                                <span className="inline-flex items-center gap-1">
                                  <span
                                    className={`h-1.5 w-1.5 rounded-full ${
                                      scene.presenterStatus === "ready"
                                        ? "bg-emerald-400"
                                        : scene.presenterStatus === "generating"
                                          ? "bg-amber-400"
                                          : "bg-zinc-600"
                                    }`}
                                  />
                                  {scene.presenterMode === "hedra"
                                    ? "Hedra"
                                    : scene.presenterMode === "uploaded"
                                      ? "Clip"
                                      : scene.presenterStatus === "ready"
                                        ? "Preview"
                                        : "Draft"}
                                </span>
                                {scene.groundingScore !== undefined && (
                                  <span
                                    className={
                                      scene.groundingScore >= 80
                                        ? "text-emerald-400"
                                        : "text-amber-400"
                                    }
                                  >
                                    {scene.groundingScore}%
                                  </span>
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  <div className="xl:col-span-5">
                    {activeScene && (
                      <SceneEditorPanel
                        key={`${activeScene._id}-${activeScene.title}-${activeScene.script}-${activeScene.beatType}-${activeScene.durationSec}`}
                        scene={activeScene}
                        index={safeSceneIndex}
                        totalScenes={scenes.length}
                        comments={activeSceneComments}
                        collaboratorName={collaboratorName}
                        onSaveScene={async (args) => {
                          await updateSceneContent(args);
                        }}
                        onMoveScene={async (sceneId, direction) => {
                          await moveScene({ sceneId, direction });
                          setSelectedSceneIndex((prev) =>
                            direction === "up"
                              ? Math.max(0, prev - 1)
                              : Math.min(scenes.length - 1, prev + 1),
                          );
                        }}
                        onDeleteScene={async (sceneId) => {
                          await deleteScene({ sceneId });
                          setSelectedSceneIndex((prev) => Math.max(0, prev - 1));
                        }}
                        onGeneratePresenter={async (sceneId) => {
                          await generateScenePresenter({ sceneId });
                        }}
                        onTranscribeScene={async (sceneId) => {
                          await transcribeSceneAudio({ sceneId });
                        }}
                        onUploadMedia={handleUploadMedia}
                        onAddComment={async (sceneId, body) => {
                          await addComment({
                            deckId: workspace.deck._id,
                            sceneId,
                            author: collaboratorName,
                            body,
                          });
                        }}
                        onToggleCommentResolved={async (commentId) => {
                          await toggleCommentResolved({ commentId });
                        }}
                      />
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
