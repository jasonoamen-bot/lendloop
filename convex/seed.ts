import { ConvexError, v } from "convex/values";
import { internalMutation } from "./_generated/server";
import { utcToday } from "./lib/dates";

const DAY_MS = 24 * 60 * 60 * 1000;

const TOOLS = [
  ["Cordless drill", "power-tools", "good", "18V, two batteries and a case."],
  ["Hedge trimmer", "garden", "worn", "Electric. Bring an extension lead."],
  ["Stand mixer", "kitchen", "like-new", "Comes with dough hook and whisk."],
  ["Three-person tent", "camping", "good", "Waterproof, ten minutes to pitch."],
] as const;

/**
 * Demo data for a local setup, including a loan that is already overdue,
 * which the app itself does not allow anyone to create. Internal only.
 *   npx convex run seed:demo '{"email":"you@example.com"}'
 */
export const demo = internalMutation({
  args: { email: v.string() },
  returns: v.string(),
  handler: async (ctx, { email }) => {
    const you = await ctx.db
      .query("users")
      .withIndex("by_email", (q) => q.eq("email", email.toLowerCase()))
      .unique();
    if (!you) throw new ConvexError("Sign in to the app with that email first.");

    const token = "demo|mara";
    const seeded = await ctx.db
      .query("users")
      .withIndex("by_token", (q) => q.eq("tokenIdentifier", token))
      .unique();
    if (seeded) return "Demo data is already there.";

    const ownerId = await ctx.db.insert("users", {
      tokenIdentifier: token,
      name: "Mara Demo",
      email: "mara@lendloop.test",
      role: "user",
      trustedLender: true,
    });
    const toolIds = [];
    for (const [name, category, condition, description] of TOOLS) {
      toolIds.push(
        await ctx.db.insert("tools", {
          ownerId,
          name,
          category,
          condition,
          description,
        }),
      );
    }
    await ctx.db.insert("loans", {
      toolId: toolIds[0],
      ownerId,
      borrowerId: you._id,
      startDate: utcToday(Date.now() - 6 * DAY_MS),
      endDate: utcToday(Date.now() - 2 * DAY_MS),
      status: "approved",
    });
    return "Added four tools and one overdue loan.";
  },
});
