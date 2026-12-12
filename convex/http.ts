import { httpRouter } from "convex/server";
import { internal } from "./_generated/api";
import { httpAction } from "./_generated/server";
import { isAcceptableAsOf, utcToday } from "./lib/dates";
import { jsonReply, unsignedJson, verifyIncoming } from "./lib/signedHttp";

function secret(): string | undefined {
  const value = process.env.LENDLOOP_HMAC_SECRET;
  return value && value.length > 0 ? value : undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const listOverdue = httpAction(async (ctx, request) => {
  const key = secret();
  const verified = await verifyIncoming(request, key);
  if (!verified.ok) {
    if (!key) return unsignedJson({ error: verified.error }, verified.status);
    return await jsonReply({ error: verified.error }, verified.status, key);
  }
  if (!isRecord(verified.json) || verified.json.op !== "list-overdue") {
    return await jsonReply({ error: "invalid_operation" }, 400, key);
  }
  const asOf = utcToday();
  const report = await ctx.runQuery(internal.overdue.listDue, { asOf });
  return await jsonReply({ event: "loans.overdue", ...report }, 200, key);
});

const ackOverdue = httpAction(async (ctx, request) => {
  const key = secret();
  const verified = await verifyIncoming(request, key);
  if (!verified.ok) {
    if (!key) return unsignedJson({ error: verified.error }, verified.status);
    return await jsonReply({ error: verified.error }, verified.status, key);
  }
  if (!isRecord(verified.json) || verified.json.op !== "ack-overdue") {
    return await jsonReply({ error: "invalid_operation" }, 400, key);
  }
  const asOf = verified.json.asOf;
  const loanIds = verified.json.loanIds;
  if (typeof asOf !== "string" || !Array.isArray(loanIds) || loanIds.some((id) => typeof id !== "string")) {
    return await jsonReply({ error: "invalid_body" }, 400, key);
  }
  if (!isAcceptableAsOf(asOf, utcToday())) {
    return await jsonReply({ error: "invalid_dates" }, 400, key);
  }
  if (loanIds.length > 100) return await jsonReply({ error: "payload_too_large" }, 413, key);
  const result = await ctx.runMutation(internal.overdue.acknowledge, {
    asOf,
    loanIds: loanIds as string[],
  });
  return await jsonReply({ event: "loans.overdue_ack", ...result }, 200, key);
});

const http = httpRouter();

http.route({
  path: "/n8n/overdue",
  method: "POST",
  handler: listOverdue,
});

http.route({
  path: "/n8n/overdue/ack",
  method: "POST",
  handler: ackOverdue,
});

export default http;
