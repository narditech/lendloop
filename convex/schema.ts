import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import {
  categoryValidator,
  conditionValidator,
  loanEventTypeValidator,
  loanStatusValidator,
  toolStatusValidator,
} from "./lib/validators";

const category = categoryValidator;
const condition = conditionValidator;
const toolStatus = toolStatusValidator;
const loanStatus = loanStatusValidator;
const loanEventType = loanEventTypeValidator;

export default defineSchema({
  users: defineTable({
    clerkId: v.string(),
    name: v.string(),
    firstName: v.string(),
    role: v.union(v.literal("admin"), v.literal("member")),
    trustedLender: v.boolean(),
  }).index("by_clerkId", ["clerkId"]),

  tools: defineTable({
    ownerId: v.id("users"),
    name: v.string(),
    category,
    condition,
    description: v.string(),
    status: toolStatus,
  })
    .index("by_owner", ["ownerId"])
    .index("by_status", ["status"])
    .index("by_category", ["category"])
    .index("by_category_and_status", ["category", "status"]),

  loans: defineTable({
    toolId: v.id("tools"),
    borrowerId: v.id("users"),
    ownerId: v.id("users"),
    startDate: v.string(),
    endDate: v.string(),
    status: loanStatus,
    reminderSentAt: v.optional(v.number()),
  })
    .index("by_tool", ["toolId"])
    .index("by_borrower", ["borrowerId"])
    .index("by_owner", ["ownerId"])
    .index("by_status", ["status"])
    .index("by_owner_and_status", ["ownerId", "status"])
    .index("by_borrower_and_status", ["borrowerId", "status"]),

  loanEvents: defineTable({
    loanId: v.id("loans"),
    type: loanEventType,
    actorId: v.optional(v.id("users")),
    at: v.number(),
    meta: v.optional(
      v.object({
        source: v.optional(v.string()),
      }),
    ),
    idempotencyKey: v.optional(v.string()),
  })
    .index("by_loan", ["loanId"])
    .index("by_idempotencyKey", ["idempotencyKey"]),
});
