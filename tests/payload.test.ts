import { describe, expect, it } from "vitest";
import { validateToolDraft } from "../convex/lib/validate";
import {
  LOAN_REQUESTED_KEYS,
  OVERDUE_LOAN_KEYS,
  PUBLIC_TOOL_KEYS,
  buildAckOverdueBody,
  buildListOverdueBody,
  buildLoanRequestedPayload,
  buildOverdueLoan,
  payloadHasContactFields,
  toPublicTool,
} from "../convex/lib/payload";

describe("minimum payloads", () => {
  it("publishes only a tool name and category", () => {
    const card = toPublicTool({
      name: "Cordless drill",
      category: "Power tools",
    });
    expect(Object.keys(card).sort()).toEqual([...PUBLIC_TOOL_KEYS].sort());
    expect(card).toEqual({ name: "Cordless drill", category: "Power tools" });
  });

  it("keeps contact fields out of the request and overdue payloads", () => {
    const requested = buildLoanRequestedPayload({
      loanId: "loan_1",
      toolId: "tool_1",
      toolName: "Cordless drill",
      ownerFirstName: "Maya",
      borrowerFirstName: "Owen",
      startDate: "2026-12-20",
      endDate: "2026-12-22",
    });
    expect(Object.keys(requested).sort()).toEqual([...LOAN_REQUESTED_KEYS].sort());
    expect(payloadHasContactFields(requested)).toBe(false);
    expect(JSON.stringify(requested)).not.toMatch(/@|email|phone/i);

    const overdue = buildOverdueLoan({
      loanId: "loan_1",
      toolName: "Pressure washer",
      ownerFirstName: "Priya",
      borrowerFirstName: "Owen",
      endDate: "2026-12-10",
      idempotencyKey: "reminder:loan_1:2026-12-12",
    });
    expect(Object.keys(overdue).sort()).toEqual([...OVERDUE_LOAN_KEYS].sort());
    expect(payloadHasContactFields(overdue)).toBe(false);

    expect(buildListOverdueBody()).toEqual({ op: "list-overdue" });
    expect(buildAckOverdueBody("2026-12-12", ["loan_1"])).toEqual({
      op: "ack-overdue",
      asOf: "2026-12-12",
      loanIds: ["loan_1"],
    });
  });
});

describe("tool drafts", () => {
  it("trims fields and rejects empty or unknown values", () => {
    expect(
      validateToolDraft({
        name: "  Drill  ",
        category: "Power tools",
        condition: "good",
        description: "  Has two batteries. ",
      }),
    ).toEqual({
      ok: true,
      value: {
        name: "Drill",
        category: "Power tools",
        condition: "good",
        description: "Has two batteries.",
      },
    });
    expect(validateToolDraft({ name: "A", category: "Power tools", condition: "good", description: "ok" }).ok).toBe(
      false,
    );
    expect(
      validateToolDraft({ name: "Drill", category: "Magic", condition: "good", description: "ok" }),
    ).toMatchObject({ ok: false, reason: "INVALID_CATEGORY" });
    expect(
      validateToolDraft({ name: "Drill", category: "Power tools", condition: "broken", description: "ok" }),
    ).toMatchObject({ ok: false, reason: "INVALID_CONDITION" });
  });
});
