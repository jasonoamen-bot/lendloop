import { httpRouter } from "convex/server";
import { internal } from "./_generated/api";
import { env, httpAction, type ActionCtx } from "./_generated/server";
import { verifySignature } from "./lib/signing";

/**
 * Everything n8n may do. All routes are POST, signed, and safe to repeat.
 * There is no route that lists users or loans.
 */
const MAX_BODY_BYTES = 8 * 1024;

type Body = Record<string, unknown>;

class BadRequest extends Error {}

function text(body: Body, field: string): string {
  const value = body[field];
  if (typeof value !== "string" || value === "") {
    throw new BadRequest(`"${field}" must be a non-empty string`);
  }
  return value;
}

const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

const http = httpRouter();

function signedRoute(
  path: string,
  handle: (ctx: ActionCtx, body: Body) => Promise<unknown>,
) {
  http.route({
    path,
    method: "POST",
    handler: httpAction(async (ctx, request) => {
      const raw = await request.text();
      if (raw.length > MAX_BODY_BYTES) {
        return reply(413, { error: "Body too large" });
      }
      // Checked before parsing, so unsigned input never reaches JSON.parse.
      const trusted = await verifySignature(
        env.N8N_TO_CONVEX_SECRET,
        path,
        raw,
        request.headers,
      );
      if (!trusted) return reply(401, { error: "Invalid signature" });

      try {
        const body: unknown = JSON.parse(raw);
        if (typeof body !== "object" || body === null) {
          throw new BadRequest("Expected a JSON object");
        }
        return reply(200, await handle(ctx, body as Body));
      } catch (error) {
        if (error instanceof BadRequest || error instanceof SyntaxError) {
          return reply(400, { error: error.message });
        }
        throw error; // A real fault: 500, so n8n retries and then reports it.
      }
    }),
  });
}

signedRoute("/n8n/deliveries/claim", async (ctx, body) => ({
  jobs: await ctx.runMutation(internal.deliveries.claimOne, {
    deliveryId: text(body, "deliveryId"),
    runId: text(body, "runId"),
  }),
}));

signedRoute("/n8n/overdue/claim", async (ctx, body) => ({
  jobs: await ctx.runMutation(internal.deliveries.claimOverdue, {
    runId: text(body, "runId"),
  }),
}));

signedRoute("/n8n/deliveries/report", async (ctx, body) => {
  const status = text(body, "status");
  if (status !== "sent" && status !== "failed") {
    throw new BadRequest('"status" must be "sent" or "failed"');
  }
  return {
    result: await ctx.runMutation(internal.deliveries.report, {
      deliveryId: text(body, "deliveryId"),
      runId: text(body, "runId"),
      status,
      error: typeof body.error === "string" ? body.error : undefined,
    }),
  };
});

signedRoute("/n8n/failures", async (ctx, body) => {
  await ctx.runMutation(internal.deliveries.recordWorkflowFailure, {
    executionId: text(body, "executionId"),
    workflow: text(body, "workflow"),
    message: text(body, "message"),
  });
  return { result: "recorded" };
});

export default http;
