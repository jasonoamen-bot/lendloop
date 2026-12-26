import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "edge-runtime",
    include: ["tests/**/*.test.ts"],
    server: { deps: { inline: ["convex-test"] } },
    env: {
      CLERK_JWT_ISSUER_DOMAIN: "https://clerk.test",
      N8N_WEBHOOK_URL: "https://n8n.test/webhook/lendloop-delivery",
      CONVEX_TO_N8N_SECRET: "test-only-convex-to-n8n-secret-000000",
      N8N_TO_CONVEX_SECRET: "test-only-n8n-to-convex-secret-000000",
    },
  },
});
