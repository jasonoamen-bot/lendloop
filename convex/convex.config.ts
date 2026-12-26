import { defineApp } from "convex/server";
import { v } from "convex/values";

// Declaring these makes a deploy fail early when one is missing, instead of
// failing later inside a request.
const app = defineApp({
  env: {
    CLERK_JWT_ISSUER_DOMAIN: v.string(),
    N8N_WEBHOOK_URL: v.string(),
    /** Signs what Convex sends to n8n. */
    CONVEX_TO_N8N_SECRET: v.string(),
    /** Verifies what n8n sends to Convex. Separate, so one leak is not both. */
    N8N_TO_CONVEX_SECRET: v.string(),
  },
});

export default app;
