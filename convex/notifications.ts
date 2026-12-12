import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalAction, internalQuery } from "./_generated/server";
import { postSignedJson } from "./lib/hmac";
import { buildLoanRequestedPayload } from "./lib/payload";

export const payloadForLoan = internalQuery({
  args: { loanId: v.id("loans") },
  handler: async (ctx, args) => {
    const loan = await ctx.db.get(args.loanId);
    if (!loan) return null;
    const tool = await ctx.db.get(loan.toolId);
    const owner = await ctx.db.get(loan.ownerId);
    const borrower = await ctx.db.get(loan.borrowerId);
    if (!tool || !owner || !borrower) return null;
    return buildLoanRequestedPayload({
      loanId: loan._id,
      toolId: tool._id,
      toolName: tool.name,
      ownerFirstName: owner.firstName,
      borrowerFirstName: borrower.firstName,
      startDate: loan.startDate,
      endDate: loan.endDate,
    });
  },
});

export const deliverLoanRequested = internalAction({
  args: { loanId: v.id("loans") },
  handler: async (ctx, args) => {
    const url = process.env.N8N_LOAN_REQUESTED_WEBHOOK_URL;
    if (!url) {
      console.log(JSON.stringify({ msg: "lendloop.notify_skipped", loanId: args.loanId }));
      return { delivered: false, reason: "not_configured" };
    }
    const secret = process.env.LENDLOOP_HMAC_SECRET;
    if (!secret) throw new Error("MISSING_HMAC_SECRET");
    const payload = await ctx.runQuery(internal.notifications.payloadForLoan, {
      loanId: args.loanId,
    });
    if (!payload) return { delivered: false, reason: "missing_loan" };
    await postSignedJson({ url, payload, secret });
    console.log(JSON.stringify({ msg: "lendloop.notify_sent", loanId: args.loanId }));
    return { delivered: true };
  },
});
