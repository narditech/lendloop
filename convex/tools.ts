import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import type { QueryCtx } from "./_generated/server";
import { internalMutation, mutation, query } from "./_generated/server";
import { refreshToolAvailability } from "./lib/availability";
import { actorFrom, requireUser } from "./lib/session";
import {
  assertAllowed,
  canEditTool,
  canRemoveTool,
  canViewAllLoans,
} from "./lib/authz";
import { categoryValidator } from "./lib/validators";
import { toPublicTool } from "./lib/payload";
import { utcToday } from "./lib/dates";
import { validateToolDraft } from "./lib/validate";

async function blockedRanges(ctx: QueryCtx, toolId: Id<"tools">) {
  const loans = await ctx.db
    .query("loans")
    .withIndex("by_tool", (q) => q.eq("toolId", toolId))
    .collect();
  return loans
    .filter((loan) => loan.status === "approved" || loan.status === "overdue")
    .map((loan) => ({ startDate: loan.startDate, endDate: loan.endDate }))
    .sort((a, b) => a.startDate.localeCompare(b.startDate));
}

function toolCard(tool: Doc<"tools">, owner: Doc<"users"> | null, viewerId: Id<"users">) {
  return {
    id: tool._id,
    name: tool.name,
    category: tool.category,
    condition: tool.condition,
    description: tool.description,
    status: tool.status,
    ownerFirstName: owner?.firstName ?? "Neighbor",
    trustedLender: owner?.trustedLender ?? false,
    isOwner: owner?._id === viewerId,
  };
}

export const listPublic = query({
  args: {},
  handler: async (ctx) => {
    const tools = await ctx.db
      .query("tools")
      .withIndex("by_status", (q) => q.eq("status", "available"))
      .collect();
    return tools
      .map((tool) => toPublicTool(tool))
      .sort((a, b) => a.name.localeCompare(b.name) || a.category.localeCompare(b.category));
  },
});

export const browse = query({
  args: {
    category: v.optional(categoryValidator),
    availability: v.optional(v.union(v.literal("available"), v.literal("lent"), v.literal("all"))),
  },
  handler: async (ctx, args) => {
    const viewer = await requireUser(ctx);
    const availability = args.availability ?? "available";
    let tools: Doc<"tools">[];
    if (args.category && availability !== "all") {
      tools = await ctx.db
        .query("tools")
        .withIndex("by_category_and_status", (q) =>
          q.eq("category", args.category!).eq("status", availability),
        )
        .collect();
    } else if (availability !== "all") {
      tools = await ctx.db
        .query("tools")
        .withIndex("by_status", (q) => q.eq("status", availability))
        .collect();
    } else if (args.category) {
      tools = await ctx.db
        .query("tools")
        .withIndex("by_category", (q) => q.eq("category", args.category!))
        .collect();
    } else {
      tools = await ctx.db.query("tools").collect();
    }
    const visible = tools.filter((tool) => tool.status !== "removed");
    const cards = [];
    for (const tool of visible) {
      const owner = await ctx.db.get(tool.ownerId);
      cards.push(toolCard(tool, owner, viewer._id));
    }
    return cards.sort((a, b) => a.name.localeCompare(b.name));
  },
});

export const mine = query({
  args: {},
  handler: async (ctx) => {
    const viewer = await requireUser(ctx);
    const tools = await ctx.db
      .query("tools")
      .withIndex("by_owner", (q) => q.eq("ownerId", viewer._id))
      .collect();
    return tools
      .filter((tool) => tool.status !== "removed")
      .map((tool) => toolCard(tool, viewer, viewer._id))
      .sort((a, b) => a.name.localeCompare(b.name));
  },
});

export const get = query({
  args: { toolId: v.id("tools") },
  handler: async (ctx, args) => {
    const viewer = await requireUser(ctx);
    const tool = await ctx.db.get(args.toolId);
    if (!tool || tool.status === "removed") throw new Error("NOT_FOUND");
    const owner = await ctx.db.get(tool.ownerId);
    return {
      ...toolCard(tool, owner, viewer._id),
      blockedRanges: await blockedRanges(ctx, tool._id),
      today: utcToday(),
    };
  },
});

export const listForAdmin = query({
  args: {},
  handler: async (ctx) => {
    const actor = actorFrom(await requireUser(ctx));
    assertAllowed(canViewAllLoans(actor));
    const tools = await ctx.db.query("tools").collect();
    const rows = [];
    for (const tool of tools) {
      if (tool.status === "removed") continue;
      const owner = await ctx.db.get(tool.ownerId);
      rows.push({
        id: tool._id,
        name: tool.name,
        category: tool.category,
        status: tool.status,
        ownerName: owner?.name ?? "Neighbor",
        trustedLender: owner?.trustedLender ?? false,
      });
    }
    return rows.sort((a, b) => a.name.localeCompare(b.name));
  },
});

export const create = mutation({
  args: {
    name: v.string(),
    category: v.string(),
    condition: v.string(),
    description: v.string(),
  },
  handler: async (ctx, args) => {
    const owner = await requireUser(ctx);
    const draft = validateToolDraft(args);
    if (!draft.ok) throw new Error(draft.reason);
    return await ctx.db.insert("tools", {
      ownerId: owner._id,
      name: draft.value.name,
      category: draft.value.category,
      condition: draft.value.condition,
      description: draft.value.description,
      status: "available",
    });
  },
});

export const update = mutation({
  args: {
    toolId: v.id("tools"),
    name: v.string(),
    category: v.string(),
    condition: v.string(),
    description: v.string(),
  },
  handler: async (ctx, args) => {
    const actor = actorFrom(await requireUser(ctx));
    const tool = await ctx.db.get(args.toolId);
    if (!tool) throw new Error("NOT_FOUND");
    assertAllowed(canEditTool(actor, tool));
    const draft = validateToolDraft(args);
    if (!draft.ok) throw new Error(draft.reason);
    await ctx.db.patch(tool._id, draft.value);
    return tool._id;
  },
});

export const remove = mutation({
  args: { toolId: v.id("tools") },
  handler: async (ctx, args) => {
    const actor = actorFrom(await requireUser(ctx));
    const tool = await ctx.db.get(args.toolId);
    if (!tool || tool.status === "removed") throw new Error("NOT_FOUND");
    assertAllowed(canRemoveTool(actor, tool));
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_tool", (q) => q.eq("toolId", tool._id))
      .collect();
    const active = loans.some((loan) => loan.status === "approved" || loan.status === "overdue");
    if (active) throw new Error("ACTIVE_LOAN");
    await ctx.db.patch(tool._id, { status: "removed" });
    return tool._id;
  },
});

/** `status` is stored, so a loan approved ahead of time needs this to flip the tool on its first day. */
export const refreshAvailability = internalMutation({
  args: {},
  handler: async (ctx) => {
    const approved = await ctx.db
      .query("loans")
      .withIndex("by_status", (q) => q.eq("status", "approved"))
      .collect();
    const toolIds = new Set(approved.map((loan) => loan.toolId));
    for (const toolId of toolIds) await refreshToolAvailability(ctx, toolId);
    return toolIds.size;
  },
});
