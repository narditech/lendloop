import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { internalMutation, internalQuery } from "./_generated/server";
import { refreshToolAvailability } from "./lib/availability";
import { isAcceptableAsOf, utcToday } from "./lib/dates";
import { decideOverdueWrite, isDueForReminder, reminderKey } from "./lib/overdue";
import { buildOverdueLoan } from "./lib/payload";

const PAGE_LIMIT = 100;

export const listDue = internalQuery({
  args: { asOf: v.string() },
  handler: async (ctx, args) => {
    const approved = await ctx.db
      .query("loans")
      .withIndex("by_status", (q) => q.eq("status", "approved"))
      .collect();
    const overdue = await ctx.db
      .query("loans")
      .withIndex("by_status", (q) => q.eq("status", "overdue"))
      .collect();
    const loans = [];
    let truncated = false;
    for (const loan of [...approved, ...overdue]) {
      const key = reminderKey(loan._id, args.asOf);
      const existing = await ctx.db
        .query("loanEvents")
        .withIndex("by_idempotencyKey", (q) => q.eq("idempotencyKey", key))
        .unique();
      if (!isDueForReminder(loan, args.asOf, existing !== null)) continue;
      if (loans.length >= PAGE_LIMIT) {
        truncated = true;
        break;
      }
      const tool = await ctx.db.get(loan.toolId);
      const owner = await ctx.db.get(loan.ownerId);
      const borrower = await ctx.db.get(loan.borrowerId);
      loans.push(
        buildOverdueLoan({
          loanId: loan._id,
          toolName: tool?.name ?? "Tool",
          ownerFirstName: owner?.firstName ?? "Neighbor",
          borrowerFirstName: borrower?.firstName ?? "Neighbor",
          endDate: loan.endDate,
          idempotencyKey: key,
        }),
      );
    }
    return { asOf: args.asOf, truncated, loans };
  },
});

export const acknowledge = internalMutation({
  args: {
    asOf: v.string(),
    loanIds: v.array(v.string()),
  },
  handler: async (ctx, args) => {
    const today = utcToday();
    if (!isAcceptableAsOf(args.asOf, today)) throw new Error("INVALID_DATES");
    if (args.loanIds.length > PAGE_LIMIT) throw new Error("PAYLOAD_TOO_LARGE");
    const results = [];
    for (const loanId of args.loanIds) {
      let loan = null;
      try {
        loan = await ctx.db.get(loanId as Id<"loans">);
      } catch {
        results.push({ loanId, status: "missing" as const });
        continue;
      }
      const decision = decideOverdueWrite({
        loan,
        asOf: args.asOf,
        loanId,
        reminderAlreadyLogged: loan
          ? (await ctx.db
              .query("loanEvents")
              .withIndex("by_idempotencyKey", (q) =>
                q.eq("idempotencyKey", reminderKey(loanId, args.asOf)),
              )
              .unique()) !== null
          : false,
        overdueAlreadyLogged: loan
          ? (await ctx.db
              .query("loanEvents")
              .withIndex("by_idempotencyKey", (q) => q.eq("idempotencyKey", `overdue:${loanId}`))
              .unique()) !== null
          : false,
      });
      if (decision.action !== "apply" || !loan) {
        results.push({ loanId, status: decision.action });
        continue;
      }
      if (decision.markStatusOverdue) {
        await ctx.db.patch(loan._id, { status: "overdue" });
      }
      if (decision.insertOverdueEvent) {
        await ctx.db.insert("loanEvents", {
          loanId: loan._id,
          type: "overdue",
          at: Date.now(),
          idempotencyKey: decision.overdueKey,
          meta: { source: "n8n" },
        });
      }
      await ctx.db.insert("loanEvents", {
        loanId: loan._id,
        type: "reminder_sent",
        at: Date.now(),
        idempotencyKey: decision.reminderKey,
        meta: { source: "n8n" },
      });
      await ctx.db.patch(loan._id, { reminderSentAt: Date.now() });
      await refreshToolAvailability(ctx, loan.toolId);
      results.push({ loanId, status: "applied" as const });
    }
    return {
      asOf: args.asOf,
      results,
      applied: results.filter((row) => row.status === "applied").length,
      duplicates: results.filter((row) => row.status === "duplicate").length,
    };
  },
});
