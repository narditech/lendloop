// @vitest-environment node
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const workflows = [
  "n8n/workflows/loan-requested.json",
  "n8n/workflows/overdue-daily.json",
  "n8n/workflows/error-handler.json",
].map((path) => ({ path, body: JSON.parse(readFileSync(path, "utf8")) as { name: string; nodes: Array<Record<string, unknown>> } }));

function code(body: { nodes: Array<Record<string, unknown>> }): string {
  return body.nodes
    .filter((node) => node.type === "n8n-nodes-base.code")
    .map((node) => String((node.parameters as { jsCode?: string }).jsCode ?? ""))
    .join("\n");
}

describe("n8n workflows", () => {
  it("ships a request workflow, a daily overdue workflow, and an error workflow", () => {
    expect(workflows.map((item) => item.body.name)).toEqual([
      "LendLoop — Loan requested",
      "LendLoop — Daily overdue",
      "LendLoop — Error handler",
    ]);
  });

  it("verifies incoming signatures in a Code node before doing anything else useful", () => {
    const loan = workflows[0]!.body;
    const source = code(loan);
    expect(source).toContain("crypto.timingSafeEqual");
    expect(source).toContain("x-lendloop-timestamp");
    expect(source).toContain("MAX_SKEW_MS = 5 * 60 * 1000");
    expect(source).toContain('payload.event !== "loan.requested"');
    expect(source).toContain("getBinaryDataBuffer");
    const webhook = loan.nodes.find((node) => node.type === "n8n-nodes-base.webhook");
    expect(webhook?.parameters).toMatchObject({
      responseMode: "responseNode",
      options: { rawBody: true },
    });
  });

  it("retries the Convex calls and signs both directions of the overdue flow", () => {
    const overdue = workflows[1]!.body;
    const httpNodes = overdue.nodes.filter((node) => node.type === "n8n-nodes-base.httpRequest");
    expect(httpNodes).toHaveLength(2);
    for (const httpNode of httpNodes) {
      expect(httpNode.retryOnFail).toBe(true);
      expect(httpNode.maxTries).toBe(4);
      expect(httpNode.waitBetweenTries).toBe(3000);
    }
    const source = code(overdue);
    expect(source).toContain('op: "list-overdue"');
    expect(source).toContain('op: "ack-overdue"');
    expect(source).toContain("timingSafeEqual");
    expect(source).toContain("lendloop.reminder");
    const schedule = overdue.nodes.find((node) => node.type === "n8n-nodes-base.scheduleTrigger");
    expect(JSON.stringify(schedule?.parameters)).toContain('"triggerAtHour":8');
  });

  it("logs failures from the error trigger without embedding a secret", () => {
    const errorWorkflow = workflows[2]!.body;
    expect(errorWorkflow.nodes.some((node) => node.type === "n8n-nodes-base.errorTrigger")).toBe(true);
    expect(code(errorWorkflow)).toContain("lendloop.workflow_failed");
    const serialized = JSON.stringify(workflows);
    expect(serialized).not.toMatch(/sk_live_|sk_test_|pk_live_|BEGIN PRIVATE|smtp/i);
    expect(serialized).not.toContain("replace_with");
  });
});
