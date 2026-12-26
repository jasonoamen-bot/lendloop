import { ConvexError, v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import {
  mutation,
  query,
  type MutationCtx,
  type QueryCtx,
} from "./_generated/server";
import { activityFor, enqueue } from "./deliveries";
import { requireAdmin, requireUser } from "./lib/auth";
import {
  assertDate,
  daysInclusive,
  MAX_LOAN_DAYS,
  overlaps,
  utcToday,
} from "./lib/dates";

/** Throws when an approved loan already covers part of these dates. */
async function assertFree(
  ctx: MutationCtx,
  toolId: Id<"tools">,
  dates: { startDate: string; endDate: string },
) {
  const today = utcToday();
  const approved = await ctx.db
    .query("loans")
    .withIndex("by_tool_status", (q) =>
      q.eq("toolId", toolId).eq("status", "approved"),
    )
    .collect();
  const clash = approved.some((loan) =>
    overlaps(dates, {
      startDate: loan.startDate,
      // An overdue tool is still out, whatever its end date says.
      endDate: loan.endDate < today ? today : loan.endDate,
    }),
  );
  if (clash) throw new ConvexError("The tool is already lent for those dates.");
}

/**
 * Loads a loan the caller owns one side of. Someone unrelated gets the same
 * answer as for a loan that does not exist, so ids cannot be probed.
 */
async function requireLoanAs(
  ctx: MutationCtx,
  loanId: Id<"loans">,
  side: "owner" | "borrower",
): Promise<Doc<"loans">> {
  const me = await requireUser(ctx);
  const loan = await ctx.db.get(loanId);
  const allowed =
    loan && (side === "owner" ? loan.ownerId : loan.borrowerId) === me._id;
  if (!allowed) throw new ConvexError("Request not found.");
  return loan;
}

export const request = mutation({
  args: { toolId: v.id("tools"), startDate: v.string(), endDate: v.string() },
  returns: v.id("loans"),
  handler: async (ctx, { toolId, startDate, endDate }) => {
    const me = await requireUser(ctx);
    assertDate(startDate);
    assertDate(endDate);
    if (startDate < utcToday()) {
      throw new ConvexError("The start date is in the past.");
    }
    if (endDate < startDate) {
      throw new ConvexError("The end date is before the start date.");
    }
    if (daysInclusive(startDate, endDate) > MAX_LOAN_DAYS) {
      throw new ConvexError(`Loans can be ${MAX_LOAN_DAYS} days at most.`);
    }

    const tool = await ctx.db.get(toolId);
    if (!tool || tool.removedAt) throw new ConvexError("Listing not found.");
    if (tool.ownerId === me._id) {
      throw new ConvexError("This is your own tool.");
    }
    await assertFree(ctx, toolId, { startDate, endDate });

    const pending = await ctx.db
      .query("loans")
      .withIndex("by_tool_status", (q) =>
        q.eq("toolId", toolId).eq("status", "pending"),
      )
      .collect();
    if (pending.some((loan) => loan.borrowerId === me._id)) {
      throw new ConvexError("You already have a request waiting on this tool.");
    }

    const loanId = await ctx.db.insert("loans", {
      toolId,
      ownerId: tool.ownerId,
      borrowerId: me._id,
      startDate,
      endDate,
      status: "pending",
    });
    await enqueue(ctx, (await ctx.db.get(loanId))!, "requested");
    return loanId;
  },
});

export const approve = mutation({
  args: { loanId: v.id("loans") },
  returns: v.null(),
  handler: async (ctx, { loanId }) => {
    const loan = await requireLoanAs(ctx, loanId, "owner");
    if (loan.status !== "pending") {
      throw new ConvexError("This request has already been answered.");
    }
    if (loan.endDate < utcToday()) {
      throw new ConvexError("Those dates have passed. Decline it instead.");
    }
    // Checked again here: another request may have been approved meanwhile.
    // Convex mutations are serialisable, so two approvals cannot both pass.
    await assertFree(ctx, loan.toolId, loan);
    await ctx.db.patch(loanId, { status: "approved" });
    await enqueue(ctx, loan, "approved");
    return null;
  },
});

export const decline = mutation({
  args: { loanId: v.id("loans") },
  returns: v.null(),
  handler: async (ctx, { loanId }) => {
    const loan = await requireLoanAs(ctx, loanId, "owner");
    if (loan.status !== "pending") {
      throw new ConvexError("This request has already been answered.");
    }
    await ctx.db.patch(loanId, { status: "declined" });
    await enqueue(ctx, loan, "declined");
    return null;
  },
});

/** The borrower can back out until the loan starts. */
export const cancel = mutation({
  args: { loanId: v.id("loans") },
  returns: v.null(),
  handler: async (ctx, { loanId }) => {
    const loan = await requireLoanAs(ctx, loanId, "borrower");
    const notStarted =
      loan.status === "approved" && loan.startDate > utcToday();
    if (loan.status !== "pending" && !notStarted) {
      throw new ConvexError("This loan can no longer be cancelled.");
    }
    await ctx.db.patch(loanId, { status: "cancelled" });
    await enqueue(ctx, loan, "cancelled");
    return null;
  },
});

/** Only the owner can say the tool is back, because only they can check. */
export const markReturned = mutation({
  args: { loanId: v.id("loans") },
  returns: v.null(),
  handler: async (ctx, { loanId }) => {
    const loan = await requireLoanAs(ctx, loanId, "owner");
    if (loan.status !== "approved" || loan.startDate > utcToday()) {
      throw new ConvexError("This tool is not out on loan.");
    }
    await ctx.db.patch(loanId, { status: "returned", returnedAt: Date.now() });
    await enqueue(ctx, loan, "returned");
    return null;
  },
});

/** What the two parties and admins see. Names only, never email addresses. */
async function present(ctx: QueryCtx, loan: Doc<"loans">) {
  const [tool, owner, borrower, activity] = await Promise.all([
    ctx.db.get(loan.toolId),
    ctx.db.get(loan.ownerId),
    ctx.db.get(loan.borrowerId),
    activityFor(ctx, loan),
  ]);
  return {
    _id: loan._id,
    toolName: tool?.name ?? "Removed tool",
    ownerName: owner?.name ?? "Former neighbour",
    borrowerName: borrower?.name ?? "Former neighbour",
    startDate: loan.startDate,
    endDate: loan.endDate,
    status: loan.status,
    returnedAt: loan.returnedAt ?? null,
    activity,
  };
}

export const myRequests = query({
  args: {},
  handler: async (ctx) => {
    const me = await requireUser(ctx);
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_borrower", (q) => q.eq("borrowerId", me._id))
      .order("desc")
      .take(50);
    return await Promise.all(loans.map((loan) => present(ctx, loan)));
  },
});

export const incoming = query({
  args: {},
  handler: async (ctx) => {
    const me = await requireUser(ctx);
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_owner", (q) => q.eq("ownerId", me._id))
      .order("desc")
      .take(50);
    return await Promise.all(loans.map((loan) => present(ctx, loan)));
  },
});

export const listForAdmin = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const loans = await ctx.db.query("loans").order("desc").take(100);
    return await Promise.all(loans.map((loan) => present(ctx, loan)));
  },
});
