import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export const role = v.union(v.literal("admin"), v.literal("user"));

export const category = v.union(
  v.literal("power-tools"),
  v.literal("hand-tools"),
  v.literal("garden"),
  v.literal("kitchen"),
  v.literal("camping"),
  v.literal("other"),
);

export const condition = v.union(
  v.literal("like-new"),
  v.literal("good"),
  v.literal("worn"),
);

export const loanStatus = v.union(
  v.literal("pending"),
  v.literal("approved"),
  v.literal("declined"),
  v.literal("cancelled"),
  v.literal("returned"),
);

export const deliveryKind = v.union(
  v.literal("requested"),
  v.literal("approved"),
  v.literal("declined"),
  v.literal("cancelled"),
  v.literal("returned"),
  v.literal("overdue"),
);

export const deliveryStatus = v.union(
  v.literal("queued"),
  v.literal("sending"),
  v.literal("sent"),
  v.literal("failed"),
);

export default defineSchema({
  users: defineTable({
    /** Clerk issuer + subject. The only thing used to recognise a caller. */
    tokenIdentifier: v.string(),
    name: v.string(),
    email: v.string(),
    role,
    trustedLender: v.boolean(),
  })
    .index("by_token", ["tokenIdentifier"])
    .index("by_email", ["email"]),

  tools: defineTable({
    ownerId: v.id("users"),
    name: v.string(),
    category,
    condition,
    description: v.string(),
    /** Set instead of deleting the row, so past loans keep their tool. */
    removedAt: v.optional(v.number()),
  })
    .index("by_removed", ["removedAt"])
    .index("by_removed_category", ["removedAt", "category"])
    .index("by_owner", ["ownerId", "removedAt"]),

  loans: defineTable({
    toolId: v.id("tools"),
    ownerId: v.id("users"),
    borrowerId: v.id("users"),
    /** Inclusive calendar dates, YYYY-MM-DD, compared in UTC. */
    startDate: v.string(),
    endDate: v.string(),
    status: loanStatus,
    returnedAt: v.optional(v.number()),
  })
    .index("by_tool_status", ["toolId", "status"])
    .index("by_borrower", ["borrowerId"])
    .index("by_owner", ["ownerId"])
    .index("by_status_end", ["status", "endDate"]),

  /**
   * One row per message we owe somebody. It is both the outbox n8n works
   * through and the activity feed shown on each loan.
   */
  deliveries: defineTable({
    /** Unique per message. Overdue keys include the date: one per loan per day. */
    key: v.string(),
    kind: deliveryKind,
    loanId: v.id("loans"),
    recipientId: v.id("users"),
    status: deliveryStatus,
    /** How many times Convex has called the n8n webhook for this row. */
    attempts: v.number(),
    /** The n8n execution that currently holds this row, and until when. */
    claimedBy: v.optional(v.string()),
    leaseUntil: v.optional(v.number()),
    sentAt: v.optional(v.number()),
    lastError: v.optional(v.string()),
  })
    .index("by_key", ["key"])
    .index("by_loan", ["loanId"])
    .index("by_status", ["status"]),

  /** Failed n8n executions, reported by the error workflow. */
  workflowFailures: defineTable({
    executionId: v.string(),
    workflow: v.string(),
    message: v.string(),
  }).index("by_execution", ["executionId"]),
});
