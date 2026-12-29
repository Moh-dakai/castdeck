# CastDeck — URL-to-Presenter Pitch Studio

Turn any product URL into an interactive, collaborative AI presenter pitch deck powered by **Convex**, **Firecrawl**, **Hedra**, and **AssemblyAI**.

## What it does

- **URL-to-Storyboard (`Firecrawl` + `Convex AI Gateway`)**: Paste a product URL to scrape clean markdown/metadata via `@mendable/firecrawl-js` and generate a structured multi-scene pitch deck via `convexGateway("openai/gpt-4o-mini")` (with deterministic HTML/script fallbacks when running locally without keys).
- **AI Presenter Video Clips (`Hedra` + `Convex File Storage`)**: Generate talking-presenter clips via `api.hedra.com/web-app/public/*` (or rehearse immediately in Studio Presenter Preview mode with Web Speech + uploaded portraits/clips stored in Convex File Storage).
- **Synced Captions & Diarized Transcripts (`AssemblyAI`)**: Transcribe uploaded/recorded voiceovers or generated clips into timed WebVTT captions with clickable timestamp seeking via `assemblyai`.
- **Realtime Multiplayer Studio (`Convex` + `@convex-dev/presence`)**: Live scene editing, reordering, inline review comments, and collaborator room presence synced automatically across connected browser tabs.

## Getting Started

1. Install dependencies:
   ```sh
   npm install
   ```
2. Start Convex and Vite:
   ```sh
   npm run dev
   ```
3. (Optional) Configure Build Break partner API keys in your Convex deployment:
   ```sh
   npx convex env set FIRECRAWL_API_KEY "fc-..."
   npx convex env set HEDRA_API_KEY "..."
   npx convex env set ASSEMBLYAI_API_KEY "..."
   ```
