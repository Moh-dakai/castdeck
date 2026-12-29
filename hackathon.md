# Hackathon log

- **Project:** CastDeck
- **Event:** Build Break
- **What it does:** Collaborative URL-to-presenter pitch studio that scrapes a product URL, generates structured pitch scenes, renders AI presenter clips, and syncs live captions.
- **Live app:** not deployed
- **Repo:** none
- **Frontend:** not deployed
- **Convex deployment:** not deployed
- **Components:** @convex-dev/presence
- **Partner stack:** convex, firecrawl, assemblyai, hedra
- **Convex features:** schema, tables, indexes, queries, mutations, actions, HTTP actions, file storage, realtime queries, AI Gateway
- **Auth:** none
- **AI models:** openai/gpt-4o-mini (via Convex AI Gateway)
- **Started:** 2026-12-29T15:09:20Z
- **Last updated:** 2026-12-29T15:45:22Z

## Partner evidence

- **Convex:** schema, indexes, queries, mutations, Node actions, HTTP actions, file storage, presence, and AI Gateway (`convex/schema.ts`, `convex/convex.config.ts`, `convex/decks.ts`, `convex/scenes.ts`, `convex/comments.ts`, `convex/presence.ts`, `convex/http.ts`, `convex/pipeline.ts`)
- **Firecrawl:** optional URL markdown scraping via `@mendable/firecrawl-js` when `FIRECRAWL_API_KEY` is set, with HTML fetch fallback (`convex/pipeline.ts`, `convex/convex.config.ts`)
- **AssemblyAI:** optional audio transcription and WebVTT caption generation via `assemblyai` when `ASSEMBLYAI_API_KEY` is set, with script-timed fallback (`convex/pipeline.ts`, `convex/convex.config.ts`)
- **Hedra:** optional AI presenter video generation against `api.hedra.com/web-app/public` when `HEDRA_API_KEY` is set, with Studio Preview fallback (`convex/pipeline.ts`, `convex/convex.config.ts`)

## Log

### 2026-12-29
Built CastDeck, a collaborative URL-to-Presenter Pitch Studio, after scaffolding the Convex + React (Vite) workspace (`package.json`, `index.html`). Added `decks`, `scenes`, and `comments` tables with indexes, Convex File Storage uploads, `@convex-dev/presence` live room collaborators, HTTP endpoints (`/api/health`, `/api/deck`, `/api/scene.vtt`), and a `"use node";` pipeline supporting Firecrawl URL scraping, Convex AI Gateway (`convexGateway("openai/gpt-4o-mini")`) script generation, Hedra presenter video jobs, and AssemblyAI WebVTT captioning with local preview fallbacks when partner keys are unset (`convex/schema.ts`, `convex/convex.config.ts`, `convex/decks.ts`, `convex/scenes.ts`, `convex/comments.ts`, `convex/presence.ts`, `convex/http.ts`, `convex/pipeline.ts`, `convex/castdeck.test.ts`, `src/App.tsx`, `src/components/PresenterPlayer.tsx`, `src/components/SceneEditorPanel.tsx`, `src/components/UrlIntakeHero.tsx`, `src/components/PartnerStatusBar.tsx`). No Git repository is initialized yet, so timestamps rely on local file modification times.
