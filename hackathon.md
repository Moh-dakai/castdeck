# Hackathon log

- **Project:** CastDeck
- **Event:** Build Break
- **What it does:** Collaborative URL-to-presenter pitch studio that scrapes a product URL, generates structured pitch scenes, renders AI presenter clips, and syncs live captions.
- **Live app:** not deployed
- **Repo:** https://github.com/Moh-dakai/castdeck
- **Frontend:** Vercel
- **Convex deployment:** unknown
- **Components:** @convex-dev/presence
- **Partner stack:** convex, firecrawl, assemblyai, hedra
- **Convex features:** schema, tables, indexes, queries, mutations, actions, HTTP actions, file storage, realtime queries, AI Gateway
- **Auth:** none
- **AI models:** openai/gpt-4o-mini (via Convex AI Gateway)
- **Started:** 2026-12-29T15:59:01Z
- **Last updated:** 2026-12-29T16:34:50Z

## Partner evidence

- **Convex:** schema, indexes, queries, mutations, Node actions, HTTP actions, file storage, presence, and AI Gateway (`convex/schema.ts`, `convex/convex.config.ts`, `convex/decks.ts`, `convex/scenes.ts`, `convex/comments.ts`, `convex/presence.ts`, `convex/http.ts`, `convex/pipeline.ts`)
- **Firecrawl:** optional URL markdown scraping via `@mendable/firecrawl-js` when `FIRECRAWL_API_KEY` is set, with HTML fetch fallback (`convex/pipeline.ts`, `convex/convex.config.ts`)
- **AssemblyAI:** optional audio transcription and WebVTT caption generation via `assemblyai` when `ASSEMBLYAI_API_KEY` is set, with script-timed fallback (`convex/pipeline.ts`, `convex/convex.config.ts`)
- **Hedra:** optional AI presenter video generation against `api.hedra.com/web-app/public` when `HEDRA_API_KEY` is set, with Studio Preview fallback (`convex/pipeline.ts`, `convex/convex.config.ts`)

## Log

### 2026-12-29 - f47d504
Built CastDeck, a collaborative URL-to-Presenter Pitch Studio, on Convex + React (Vite) and pushed the initial commit to GitHub (`package.json`, `index.html`). Added `decks`, `scenes`, and `comments` tables with indexes, Convex File Storage uploads, `@convex-dev/presence` live room collaborators, HTTP endpoints (`/api/health`, `/api/deck`, `/api/scene.vtt`), and a `"use node";` pipeline supporting Firecrawl URL scraping, Convex AI Gateway (`convexGateway("openai/gpt-4o-mini")`) script generation, Hedra presenter video jobs, and AssemblyAI WebVTT captioning with local preview fallbacks when partner keys are unset (`convex/schema.ts`, `convex/convex.config.ts`, `convex/decks.ts`, `convex/scenes.ts`, `convex/comments.ts`, `convex/presence.ts`, `convex/http.ts`, `convex/pipeline.ts`, `convex/castdeck.test.ts`, `src/App.tsx`, `src/components/PresenterPlayer.tsx`, `src/components/SceneEditorPanel.tsx`, `src/components/UrlIntakeHero.tsx`, `src/components/PartnerStatusBar.tsx`). Linked Vercel hosting (`castdeck`).

### 2026-12-29 - working tree
Added deterministic claim-grounding verification so plain code checks every spoken script sentence and metric against scraped page text (`verifyScriptAgainstSource` in `convex/pipelineHelpers.ts`, `convex/decks.ts`, `convex/scenes.ts`, `src/components/SceneEditorPanel.tsx`). Added a pitch time-budget engine (`updateTargetDuration`, `fitDeckToBudget`), live timestamped audience reaction pins (`reactions` table in `convex/schema.ts`, `convex/reactions.ts`, `src/components/PresenterPlayer.tsx`), and client-side 16:9 `.webm` video export with burned-in captions (`src/components/PresenterPlayer.tsx`), verified by `convex/castdeck.test.ts`.
