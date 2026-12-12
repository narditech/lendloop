import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import { mutation, query } from "./_generated/server";
import { refreshToolAvailability } from "./lib/availability";
import {
  assertAllowed,
  canDecideLoan,
  canMarkReturned,
  canRequestBorrow,
  canViewAllLoans,
  canViewLoan,
} from "./lib/authz";
import { hasBlockingOverlap, isPastDue, utcToday, validateLoanRange } from "./lib/dates";
import { dateFailureCode } from "./lib/validate";
import { actorFrom, requireUser } from "./lib/session";

async function loanView(
  ctx: QueryCtx | MutationCtx,
  loan: Doc<"loans">,
  viewerId: Id<"users"> | null,
) {
  const tool = await ctx.db.get(loan.toolId);
  const owner = await ctx.db.get(loan.ownerId);
  const borrower = await ctx.db.get(loan.borrowerId);
  const today = utcToday();
  return {
    id: loan._id,
    toolId: loan.toolId,
    toolName: tool?.name ?? "Removed tool",
    category: tool?.category ?? "Hand tools",
    status: loan.status,
    startDate: loan.startDate,
    endDate: loan.endDate,
    pastDue: isPastDue(loan.status, loan.endDate, today),
    ownerFirstName: owner?.firstName ?? "Neighbor",
    borrowerFirstName: borrower?.firstName ?? "Neighbor",
    trustedLender: owner?.trustedLender ?? false,
    isOwner: viewerId !== null && loan.ownerId === viewerId,
    isBorrower: viewerId !== null && loan.borrowerId === viewerId,
  };
}

export const request = mutation({
  args: {
    toolId: v.id("tools"),
    startDate: v.string(),
    endDate: v.string(),
  },
  handler: async (ctx, args) => {
    const borrower = await requireUser(ctx);
    const tool = await ctx.db.get(args.toolId);
    if (!tool || tool.status === "removed") throw new Error("NOT_FOUND");
    const actor = actorFrom(borrower);
    if (actor.id === tool.ownerId) throw new Error("OWN_TOOL");
    assertAllowed(canRequestBorrow(actor, tool));
    const dates = validateLoanRange(args.startDate, args.endDate, utcToday());
    if (!dates.ok) throw new Error(dateFailureCode(dates.reason));
    const existing = await ctx.db
      .query("loans")
      .withIndex("by_tool", (q) => q.eq("toolId", tool._id))
      .collect();
    if (
      hasBlockingOverlap(
        { startDate: args.startDate, endDate: args.endDate },
        existing.map((loan) => ({
          id: loan._id,
          startDate: loan.startDate,
          endDate: loan.endDate,
          status: loan.status,
        })),
      )
    ) {
      throw new Error("OVERLAP");
    }
    const openDuplicate = existing.some(
      (loan) =>
        loan.borrowerId === borrower._id &&
        loan.status === "requested" &&
        loan.startDate === args.startDate &&
        loan.endDate === args.endDate,
    );
    if (openDuplicate) throw new Error("DUPLICATE_REQUEST");
    const loanId = await ctx.db.insert("loans", {
      toolId: tool._id,
      borrowerId: borrower._id,
      ownerId: tool.ownerId,
      startDate: args.startDate,
      endDate: args.endDate,
      status: "requested",
    });
    await ctx.db.insert("loanEvents", {
      loanId,
      type: "requested",
      actorId: borrower._id,
      at: Date.now(),
    });
    await ctx.scheduler.runAfter(0, internal.notifications.deliverLoanRequested, { loanId });
    return loanId;
  },
});

export const decide = mutation({
  args: {
    loanId: v.id("loans"),
    decision: v.union(v.literal("approved"), v.literal("declined")),
  },
  handler: async (ctx, args) => {
    const actor = actorFrom(await requireUser(ctx));
    const loan = await ctx.db.get(args.loanId);
    if (!loan) throw new Error("NOT_FOUND");
    assertAllowed(canDecideLoan(actor, loan));
    if (loan.status !== "requested") throw new Error("INVALID_STATE");
    if (args.decision === "declined") {
      await ctx.db.patch(loan._id, { status: "declined" });
      await ctx.db.insert("loanEvents", {
        loanId: loan._id,
        type: "declined",
        actorId: actor.id as Id<"users">,
        at: Date.now(),
      });
      return loan._id;
    }
    const dates = validateLoanRange(loan.startDate, loan.endDate, utcToday());
    if (!dates.ok) throw new Error(dateFailureCode(dates.reason));
    const tool = await ctx.db.get(loan.toolId);
    if (!tool || tool.status === "removed") throw new Error("NOT_FOUND");
    const existing = await ctx.db
      .query("loans")
      .withIndex("by_tool", (q) => q.eq("toolId", loan.toolId))
      .collect();
    if (
      hasBlockingOverlap(
        loan,
        existing.map((item) => ({
          id: item._id,
          startDate: item.startDate,
          endDate: item.endDate,
          status: item.status,
        })),
        loan._id,
      )
    ) {
      throw new Error("OVERLAP");
    }
    await ctx.db.patch(loan._id, { status: "approved" });
    await ctx.db.insert("loanEvents", {
      loanId: loan._id,
      type: "approved",
      actorId: actor.id as Id<"users">,
      at: Date.now(),
    });
    await refreshToolAvailability(ctx, loan.toolId);
    return loan._id;
  },
});

export const markReturned = mutation({
  args: { loanId: v.id("loans") },
  handler: async (ctx, args) => {
    const actor = actorFrom(await requireUser(ctx));
    const loan = await ctx.db.get(args.loanId);
    if (!loan) throw new Error("NOT_FOUND");
    assertAllowed(canMarkReturned(actor, loan));
    if (loan.status !== "approved" && loan.status !== "overdue") throw new Error("INVALID_STATE");
    await ctx.db.patch(loan._id, { status: "returned" });
    await ctx.db.insert("loanEvents", {
      loanId: loan._id,
      type: "returned",
      actorId: actor.id as Id<"users">,
      at: Date.now(),
    });
    await refreshToolAvailability(ctx, loan.toolId);
    return loan._id;
  },
});

export const mine = query({
  args: {},
  handler: async (ctx) => {
    const viewer = await requireUser(ctx);
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_borrower", (q) => q.eq("borrowerId", viewer._id))
      .collect();
    const rows = [];
    for (const loan of loans) rows.push(await loanView(ctx, loan, viewer._id));
    return rows.sort((a, b) => b.startDate.localeCompare(a.startDate));
  },
});

export const incoming = query({
  args: {
    status: v.optional(
      v.union(
        v.literal("requested"),
        v.literal("approved"),
        v.literal("declined"),
        v.literal("returned"),
        v.literal("overdue"),
        v.literal("all"),
      ),
    ),
  },
  handler: async (ctx, args) => {
    const viewer = await requireUser(ctx);
    const status = args.status ?? "requested";
    const loans =
      status === "all"
        ? await ctx.db
            .query("loans")
            .withIndex("by_owner", (q) => q.eq("ownerId", viewer._id))
            .collect()
        : await ctx.db
            .query("loans")
            .withIndex("by_owner_and_status", (q) =>
              q.eq("ownerId", viewer._id).eq("status", status),
            )
            .collect();
    const rows = [];
    for (const loan of loans) rows.push(await loanView(ctx, loan, viewer._id));
    return rows.sort((a, b) => a.startDate.localeCompare(b.startDate));
  },
});

export const listAll = query({
  args: {},
  handler: async (ctx) => {
    const viewer = await requireUser(ctx);
    assertAllowed(canViewAllLoans(actorFrom(viewer)));
    const loans = await ctx.db.query("loans").collect();
    const rows = [];
    for (const loan of loans) {
      const view = await loanView(ctx, loan, viewer._id);
      const owner = await ctx.db.get(loan.ownerId);
      const borrower = await ctx.db.get(loan.borrowerId);
      rows.push({
        ...view,
        ownerName: owner?.name ?? "Neighbor",
        borrowerName: borrower?.name ?? "Neighbor",
      });
    }
    return rows.sort((a, b) => b.startDate.localeCompare(a.startDate));
  },
});

export const get = query({
  args: { loanId: v.id("loans") },
  handler: async (ctx, args) => {
    const viewer = await requireUser(ctx);
    const loan = await ctx.db.get(args.loanId);
    if (!loan) throw new Error("NOT_FOUND");
    assertAllowed(canViewLoan(actorFrom(viewer), loan));
    const events = await ctx.db
      .query("loanEvents")
      .withIndex("by_loan", (q) => q.eq("loanId", loan._id))
      .collect();
    const timeline = [];
    for (const event of events) {
      const actor = event.actorId ? await ctx.db.get(event.actorId) : null;
      timeline.push({
        id: event._id,
        type: event.type,
        at: event.at,
        actorFirstName: actor?.firstName ?? null,
        source: event.meta?.source ?? null,
      });
    }
    timeline.sort((a, b) => a.at - b.at);
    return {
      ...(await loanView(ctx, loan, viewer._id)),
      events: timeline,
    };
  },
});
