import type { Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { utcToday } from "./dates";

export async function refreshToolAvailability(ctx: MutationCtx, toolId: Id<"tools">) {
  const tool = await ctx.db.get(toolId);
  if (!tool || tool.status === "removed") return;
  const today = utcToday();
  const loans = await ctx.db
    .query("loans")
    .withIndex("by_tool", (q) => q.eq("toolId", toolId))
    .collect();
  // An approved loan past its end date is still out: only the owner's "returned" brings the tool back.
  const outToday = loans.some(
    (loan) => loan.status === "overdue" || (loan.status === "approved" && loan.startDate <= today),
  );
  const next = outToday ? "lent" : "available";
  if (tool.status !== next) await ctx.db.patch(toolId, { status: next });
}
