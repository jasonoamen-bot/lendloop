import { ConvexError, v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import {
  mutation,
  query,
  type MutationCtx,
  type QueryCtx,
} from "./_generated/server";
import { requireUser } from "./lib/auth";
import { assertDate, utcToday } from "./lib/dates";
import { enqueue } from "./deliveries";
import { category, condition } from "./schema";

const fields = {
  name: v.string(),
  category,
  condition,
  description: v.string(),
};

function clean<T extends { name: string; description: string }>(input: T): T {
  const name = input.name.trim();
  const description = input.description.trim();
  if (name.length < 2 || name.length > 60) {
    throw new ConvexError("The name must be 2 to 60 characters.");
  }
  if (description.length > 300) {
    throw new ConvexError("Keep the description under 300 characters.");
  }
  return { ...input, name, description };
}

/**
 * The approved loan that has the tool out of the owner's hands today, if any.
 * A loan past its end date still counts until the owner marks it returned.
 */
async function currentLoan(
  ctx: QueryCtx | MutationCtx,
  toolId: Id<"tools">,
  today: string,
): Promise<Doc<"loans"> | undefined> {
  const approved = await ctx.db
    .query("loans")
    .withIndex("by_tool_status", (q) =>
      q.eq("toolId", toolId).eq("status", "approved"),
    )
    .collect();
  return approved.find((loan) => loan.startDate <= today);
}

/**
 * The only query that works signed out. It returns name and category and
 * nothing else: no owner, no id, no description.
 *
 * `today` comes from the client because Convex caches query results, so a
 * query that read the clock itself would go stale overnight. It only affects
 * what is displayed. Every rule is checked against the server's clock.
 */
export const listPublic = query({
  args: { today: v.string() },
  returns: v.array(v.object({ name: v.string(), category })),
  handler: async (ctx, { today }) => {
    assertDate(today);
    const tools = await ctx.db
      .query("tools")
      .withIndex("by_removed", (q) => q.eq("removedAt", undefined))
      .order("desc")
      .take(60);
    const loans = await Promise.all(
      tools.map((tool) => currentLoan(ctx, tool._id, today)),
    );
    return tools
      .filter((_, i) => !loans[i])
      .map(({ name, category }) => ({ name, category }));
  },
});

export const list = query({
  args: { today: v.string(), category: v.optional(category) },
  handler: async (ctx, args) => {
    const me = await requireUser(ctx);
    assertDate(args.today);
    const { category } = args;
    const tools = await (category
      ? ctx.db
          .query("tools")
          .withIndex("by_removed_category", (q) =>
            q.eq("removedAt", undefined).eq("category", category),
          )
      : ctx.db
          .query("tools")
          .withIndex("by_removed", (q) => q.eq("removedAt", undefined))
    )
      .order("desc")
      .take(100);

    return await Promise.all(
      tools.map(async (tool) => {
        const [owner, loan] = await Promise.all([
          ctx.db.get(tool.ownerId),
          currentLoan(ctx, tool._id, args.today),
        ]);
        return {
          _id: tool._id,
          name: tool.name,
          category: tool.category,
          condition: tool.condition,
          description: tool.description,
          ownerName: owner?.name ?? "Former neighbour",
          trustedLender: owner?.trustedLender ?? false,
          isMine: tool.ownerId === me._id,
          availability: loan
            ? { status: "on-loan" as const, until: loan.endDate }
            : { status: "available" as const },
        };
      }),
    );
  },
});

export const mine = query({
  args: { today: v.string() },
  handler: async (ctx, { today }) => {
    const me = await requireUser(ctx);
    assertDate(today);
    const tools = await ctx.db
      .query("tools")
      .withIndex("by_owner", (q) =>
        q.eq("ownerId", me._id).eq("removedAt", undefined),
      )
      .order("desc")
      .take(100);
    return await Promise.all(
      tools.map(async (tool) => {
        const loan = await currentLoan(ctx, tool._id, today);
        return {
          _id: tool._id,
          name: tool.name,
          category: tool.category,
          condition: tool.condition,
          description: tool.description,
          onLoanUntil: loan?.endDate ?? null,
        };
      }),
    );
  },
});

export const create = mutation({
  args: fields,
  returns: v.id("tools"),
  handler: async (ctx, args) => {
    const me = await requireUser(ctx);
    return await ctx.db.insert("tools", { ...clean(args), ownerId: me._id });
  },
});

export const update = mutation({
  args: { toolId: v.id("tools"), ...fields },
  returns: v.null(),
  handler: async (ctx, { toolId, ...input }) => {
    const me = await requireUser(ctx);
    const tool = await ctx.db.get(toolId);
    if (!tool || tool.removedAt) throw new ConvexError("Listing not found.");
    if (tool.ownerId !== me._id) {
      throw new ConvexError("You can only edit your own listings.");
    }
    await ctx.db.patch(toolId, clean(input));
    return null;
  },
});

/** Owners remove their own listings. Admins can remove any. */
export const remove = mutation({
  args: { toolId: v.id("tools") },
  returns: v.null(),
  handler: async (ctx, { toolId }) => {
    const me = await requireUser(ctx);
    const tool = await ctx.db.get(toolId);
    if (!tool || tool.removedAt) throw new ConvexError("Listing not found.");
    const isOwner = tool.ownerId === me._id;
    if (!isOwner && me.role !== "admin") {
      throw new ConvexError("You can only remove your own listings.");
    }
    const loansWith = (status: "approved" | "pending") =>
      ctx.db
        .query("loans")
        .withIndex("by_tool_status", (q) =>
          q.eq("toolId", toolId).eq("status", status),
        )
        .collect();

    const approved = await loansWith("approved");
    // An admin taking down a bad listing should not have to wait for a return.
    if (approved.length > 0 && me.role !== "admin") {
      throw new ConvexError(
        "This tool is promised or on loan. Finish that loan first.",
      );
    }

    await ctx.db.patch(toolId, { removedAt: Date.now() });

    // Nobody should be left waiting on a tool that is gone. Loans already in
    // progress stay open so they can still be marked as returned.
    const today = utcToday();
    const waiting = [
      ...(await loansWith("pending")),
      ...approved.filter((loan) => loan.startDate > today),
    ];
    for (const loan of waiting) {
      await ctx.db.patch(loan._id, { status: "declined" });
      await enqueue(ctx, loan, "declined");
    }
    return null;
  },
});
