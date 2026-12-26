import { ConvexError, v } from "convex/values";
import { internalMutation, mutation, query } from "./_generated/server";
import { getUser, requireAdmin } from "./lib/auth";
import { role } from "./schema";

/** Creates or refreshes the caller's row. Called once after sign-in. */
export const store = mutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new ConvexError("Please sign in first.");
    if (!identity.email) {
      // Usually means the Clerk JWT template in the README is missing a claim.
      throw new ConvexError("Your sign-in did not include an email address.");
    }
    const profile = {
      name: identity.name ?? identity.givenName ?? "Neighbour",
      email: identity.email.toLowerCase(),
    };

    const existing = await getUser(ctx);
    if (existing) {
      await ctx.db.patch(existing._id, profile);
    } else {
      // Everyone starts as a plain user. There is no client path to admin.
      await ctx.db.insert("users", {
        ...profile,
        tokenIdentifier: identity.tokenIdentifier,
        role: "user",
        trustedLender: false,
      });
    }
    return null;
  },
});

export const me = query({
  args: {},
  handler: async (ctx) => {
    const user = await getUser(ctx);
    return user && { _id: user._id, name: user.name, role: user.role };
  },
});

export const listForAdmin = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const users = await ctx.db.query("users").take(200);
    return users.map((u) => ({
      _id: u._id,
      name: u.name,
      role: u.role,
      trustedLender: u.trustedLender,
    }));
  },
});

export const setTrustedLender = mutation({
  args: { userId: v.id("users"), trusted: v.boolean() },
  returns: v.null(),
  handler: async (ctx, { userId, trusted }) => {
    await requireAdmin(ctx);
    if (!(await ctx.db.get(userId))) throw new ConvexError("User not found.");
    await ctx.db.patch(userId, { trustedLender: trusted });
    return null;
  },
});

/**
 * Internal, so no browser can call it. The first admin is made by whoever
 * already has access to the deployment:
 *   npm run make-admin -- you@example.com
 */
export const setRole = internalMutation({
  args: { email: v.string(), role },
  returns: v.null(),
  handler: async (ctx, args) => {
    const user = await ctx.db
      .query("users")
      .withIndex("by_email", (q) => q.eq("email", args.email.toLowerCase()))
      .unique();
    if (!user) throw new ConvexError("No user with that email has signed in.");
    await ctx.db.patch(user._id, { role: args.role });
    return null;
  },
});
