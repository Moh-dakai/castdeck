import { defineApp } from "convex/server";
import { v } from "convex/values";
import presence from "@convex-dev/presence/convex.config.js";

const app = defineApp({
  env: {
    FIRECRAWL_API_KEY: v.optional(v.string()),
    HEDRA_API_KEY: v.optional(v.string()),
    ASSEMBLYAI_API_KEY: v.optional(v.string()),
  },
});

app.use(presence);

export default app;
