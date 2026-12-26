import { ConvexError, v, type Infer } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import {
  env,
  internalAction,
  internalMutation,
  mutation,
  query,
  type MutationCtx,
  type QueryCtx,
} from "./_generated/server";
import { requireAdmin } from "./lib/auth";
import { utcToday } from "./lib/dates";
import { signedHeaders } from "./lib/signing";
import { deliveryKind } from "./schema";

/**
 * How a message gets sent:
 *
 *   1. A loan mutation writes a delivery row in the same transaction, so a
 *      status change can never be saved without its notification.
 *   2. `dispatch` calls the n8n webhook with the row's id and nothing else.
 *   3. n8n claims the row. Only the claim returns who to write to.
 *   4. n8n sends the message and reports the result back.
 *
 * `dispatch` keeps calling until the row is reported as sent. That covers n8n
 * being down and a workflow dying halfway with the same loop. The claim makes
 * the repeats harmless.
 */
type Kind = Infer<typeof deliveryKind>;

const SECOND = 1000;
const MINUTE = 60 * SECOND;

/** Wait after each webhook call before checking on it again. */
const RETRY_DELAYS = [
  30 * SECOND,
  2 * MINUTE,
  10 * MINUTE,
  60 * MINUTE,
  60 * MINUTE,
];

/**
 * How long one n8n execution may hold a row before another can take it. The
 * overdue run gets longer because it sends its whole batch in one go.
 */
const NOTIFICATION_LEASE = 90 * SECOND;
const OVERDUE_LEASE = 10 * MINUTE;

const OVERDUE_BATCH = 50;

/** Webhook path, also the signed "purpose" of the request. */
const WEBHOOK_PURPOSE = "/lendloop/delivery";

const job = v.object({
  deliveryId: v.id("deliveries"),
  kind: deliveryKind,
  to: v.string(),
  firstName: v.string(),
  toolName: v.string(),
  startDate: v.string(),
  endDate: v.string(),
});

const recipientOf = (loan: Doc<"loans">, kind: Kind) =>
  kind === "requested" || kind === "cancelled" ? loan.ownerId : loan.borrowerId;

/** Error text is shown to admins, so keep it short and free of addresses. */
function scrub(message: string): string {
  return message.replace(/[^\s<>"']+@[^\s<>"']+/g, "[email]").slice(0, 200);
}

export async function enqueue(
  ctx: MutationCtx,
  loan: Doc<"loans">,
  kind: Exclude<Kind, "overdue">,
) {
  const deliveryId = await ctx.db.insert("deliveries", {
    // Each of these happens at most once in a loan's life.
    key: `${kind}:${loan._id}`,
    kind,
    loanId: loan._id,
    recipientId: recipientOf(loan, kind),
    status: "queued",
    attempts: 0,
  });
  await ctx.scheduler.runAfter(0, internal.deliveries.dispatch, { deliveryId });
}

// --- Convex to n8n -------------------------------------------------------

/** Counts the attempt and books the next check before anything can fail. */
export const beginAttempt = internalMutation({
  args: { deliveryId: v.id("deliveries") },
  returns: v.boolean(),
  handler: async (ctx, { deliveryId }) => {
    const row = await ctx.db.get(deliveryId);
    if (!row || row.status === "sent") return false;
    const delay = RETRY_DELAYS[row.attempts];
    if (delay === undefined) {
      await ctx.db.patch(deliveryId, { status: "failed" });
      return false;
    }
    await ctx.db.patch(deliveryId, { attempts: row.attempts + 1 });
    await ctx.scheduler.runAfter(delay, internal.deliveries.dispatch, {
      deliveryId,
    });
    return true;
  },
});

export const noteError = internalMutation({
  args: { deliveryId: v.id("deliveries"), error: v.string() },
  returns: v.null(),
  handler: async (ctx, { deliveryId, error }) => {
    const row = await ctx.db.get(deliveryId);
    if (row && row.status !== "sent") {
      await ctx.db.patch(deliveryId, { lastError: scrub(error) });
    }
    return null;
  },
});

export const dispatch = internalAction({
  args: { deliveryId: v.id("deliveries") },
  returns: v.null(),
  handler: async (ctx, { deliveryId }) => {
    const go = await ctx.runMutation(internal.deliveries.beginAttempt, {
      deliveryId,
    });
    if (!go) return null;

    const body = JSON.stringify({ deliveryId });
    let error: string | null = null;
    try {
      const response = await fetch(env.N8N_WEBHOOK_URL, {
        method: "POST",
        headers: await signedHeaders(
          env.CONVEX_TO_N8N_SECRET,
          WEBHOOK_PURPOSE,
          body,
        ),
        body,
        signal: AbortSignal.timeout(10 * SECOND),
      });
      if (!response.ok) error = `n8n answered ${response.status}`;
    } catch {
      error = "n8n could not be reached";
    }
    if (error) {
      await ctx.runMutation(internal.deliveries.noteError, {
        deliveryId,
        error,
      });
    }
    return null;
  },
});

// --- n8n to Convex -------------------------------------------------------

/**
 * Whether this execution may take the row. Asking twice from the same
 * execution is allowed, so n8n can retry the HTTP call if an answer is lost.
 */
function canClaim(row: Doc<"deliveries">, runId: string): boolean {
  if (row.status === "sent") return false;
  if (row.status !== "sending") return true;
  return row.claimedBy === runId || (row.leaseUntil ?? 0) < Date.now();
}

const claimFor = (runId: string, lease: number) => ({
  status: "sending" as const,
  claimedBy: runId,
  leaseUntil: Date.now() + lease,
});

/** The fields needed to write the message, and no others. */
async function toJob(
  ctx: MutationCtx,
  deliveryId: Id<"deliveries">,
): Promise<Infer<typeof job> | null> {
  const row = await ctx.db.get(deliveryId);
  const loan = row && (await ctx.db.get(row.loanId));
  const tool = loan && (await ctx.db.get(loan.toolId));
  const recipient = row && (await ctx.db.get(row.recipientId));
  if (!row || !loan || !tool || !recipient) return null;
  return {
    deliveryId,
    kind: row.kind,
    to: recipient.email,
    firstName: recipient.name.split(" ")[0],
    toolName: tool.name,
    startDate: loan.startDate,
    endDate: loan.endDate,
  };
}

export const claimOne = internalMutation({
  args: { deliveryId: v.string(), runId: v.string() },
  returns: v.array(job),
  handler: async (ctx, args) => {
    const id = ctx.db.normalizeId("deliveries", args.deliveryId);
    const row = id && (await ctx.db.get(id));
    if (!row || !canClaim(row, args.runId)) return [];
    await ctx.db.patch(row._id, claimFor(args.runId, NOTIFICATION_LEASE));
    const claimed = await toJob(ctx, row._id);
    return claimed ? [claimed] : [];
  },
});

/**
 * Finds overdue loans that have not been reminded today and claims them. The
 * key holds the date, so running the workflow twice in a day sends one
 * reminder, and running it tomorrow sends the next.
 */
export const claimOverdue = internalMutation({
  args: { runId: v.string() },
  returns: v.array(job),
  handler: async (ctx, { runId }) => {
    const today = utcToday();
    const jobs: Infer<typeof job>[] = [];
    const overdue = ctx.db
      .query("loans")
      .withIndex("by_status_end", (q) =>
        q.eq("status", "approved").lt("endDate", today),
      );

    for await (const loan of overdue) {
      if (jobs.length === OVERDUE_BATCH) break;
      const key = `overdue:${loan._id}:${today}`;
      const row = await ctx.db
        .query("deliveries")
        .withIndex("by_key", (q) => q.eq("key", key))
        .unique();
      if (row && !canClaim(row, runId)) continue;

      let deliveryId = row?._id;
      if (deliveryId) {
        await ctx.db.patch(deliveryId, claimFor(runId, OVERDUE_LEASE));
      } else {
        deliveryId = await ctx.db.insert("deliveries", {
          key,
          kind: "overdue",
          loanId: loan._id,
          recipientId: loan.borrowerId,
          attempts: 0,
          ...claimFor(runId, OVERDUE_LEASE),
        });
      }
      await ctx.scheduler.runAfter(
        OVERDUE_LEASE,
        internal.deliveries.expireClaim,
        { deliveryId, runId },
      );
      const claimed = await toJob(ctx, deliveryId);
      if (claimed) jobs.push(claimed);
    }
    return jobs;
  },
});

/**
 * Notifications are chased by `dispatch`. Reminders have nobody chasing them,
 * so one that n8n claimed and never reported is marked as failed here.
 */
export const expireClaim = internalMutation({
  args: { deliveryId: v.id("deliveries"), runId: v.string() },
  returns: v.null(),
  handler: async (ctx, { deliveryId, runId }) => {
    const row = await ctx.db.get(deliveryId);
    if (row?.status === "sending" && row.claimedBy === runId) {
      await ctx.db.patch(deliveryId, {
        status: "failed",
        leaseUntil: undefined,
        lastError: "n8n never reported back",
      });
    }
    return null;
  },
});

/** Records the result. Safe to repeat: "sent" is final and set only once. */
export const report = internalMutation({
  args: {
    deliveryId: v.string(),
    runId: v.string(),
    status: v.union(v.literal("sent"), v.literal("failed")),
    error: v.optional(v.string()),
  },
  returns: v.union(
    v.literal("recorded"),
    v.literal("duplicate"),
    v.literal("ignored"),
  ),
  handler: async (ctx, args) => {
    const id = ctx.db.normalizeId("deliveries", args.deliveryId);
    const row = id && (await ctx.db.get(id));
    if (!row) return "ignored";
    if (row.status === "sent") return "duplicate";

    if (args.status === "sent") {
      // Accepted even from a run whose lease ran out: the message did go out.
      await ctx.db.patch(row._id, {
        status: "sent",
        sentAt: Date.now(),
        leaseUntil: undefined,
        lastError: undefined,
      });
      return "recorded";
    }

    // A late failure must not undo a newer run that now holds the row.
    if (row.claimedBy !== args.runId) return "ignored";
    await ctx.db.patch(row._id, {
      status: "failed",
      leaseUntil: undefined,
      lastError: scrub(args.error ?? "Sending failed"),
    });
    return "recorded";
  },
});

export const recordWorkflowFailure = internalMutation({
  args: {
    executionId: v.string(),
    workflow: v.string(),
    message: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const seen = await ctx.db
      .query("workflowFailures")
      .withIndex("by_execution", (q) => q.eq("executionId", args.executionId))
      .unique();
    if (!seen) {
      await ctx.db.insert("workflowFailures", {
        executionId: args.executionId.slice(0, 64),
        workflow: args.workflow.slice(0, 80),
        message: scrub(args.message),
      });
    }
    return null;
  },
});

// --- What people see -----------------------------------------------------

/** Automation history for one loan. The caller has checked who is asking. */
export async function activityFor(ctx: QueryCtx, loan: Doc<"loans">) {
  const rows = await ctx.db
    .query("deliveries")
    .withIndex("by_loan", (q) => q.eq("loanId", loan._id))
    .order("desc")
    .take(5);
  return rows.map((row) => ({
    _id: row._id,
    kind: row.kind,
    status: row.status,
    to: row.recipientId === loan.ownerId ? ("lender" as const) : ("borrower" as const),
    at: row.sentAt ?? row._creationTime,
  }));
}

export const problems = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const [failed, failures] = await Promise.all([
      ctx.db
        .query("deliveries")
        .withIndex("by_status", (q) => q.eq("status", "failed"))
        .order("desc")
        .take(20),
      ctx.db.query("workflowFailures").order("desc").take(20),
    ]);
    return {
      deliveries: failed.map((row) => ({
        _id: row._id,
        kind: row.kind,
        attempts: row.attempts,
        error: row.lastError ?? null,
        at: row._creationTime,
      })),
      workflows: failures.map((row) => ({
        _id: row._id,
        workflow: row.workflow,
        message: row.message,
        at: row._creationTime,
      })),
    };
  },
});

/** Starts a failed notification again, with a fresh set of attempts. */
export const retry = mutation({
  args: { deliveryId: v.id("deliveries") },
  returns: v.null(),
  handler: async (ctx, { deliveryId }) => {
    await requireAdmin(ctx);
    const row = await ctx.db.get(deliveryId);
    if (row?.status !== "failed") throw new ConvexError("Nothing to retry.");
    if (row.kind === "overdue") {
      throw new ConvexError("The next daily run sends a new reminder.");
    }
    await ctx.db.patch(deliveryId, { status: "queued", attempts: 0 });
    await ctx.scheduler.runAfter(0, internal.deliveries.dispatch, {
      deliveryId,
    });
    return null;
  },
});
