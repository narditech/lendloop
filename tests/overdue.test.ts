import { describe, expect, it } from "vitest";
import { decideOverdueWrite, isDueForReminder, overdueStatusKey, reminderKey } from "../convex/lib/overdue";

const loanId = "loan_1";
const asOf = "2026-12-12";

describe("overdue decisions", () => {
  it("builds one reminder key per loan per day and one overdue key per loan", () => {
    expect(reminderKey(loanId, asOf)).toBe("reminder:loan_1:2026-12-12");
    expect(reminderKey(loanId, "2026-12-13")).not.toBe(reminderKey(loanId, asOf));
    expect(overdueStatusKey(loanId)).toBe("overdue:loan_1");
  });

  it("selects approved and overdue loans whose end date is before asOf and that were not reminded today", () => {
    expect(isDueForReminder({ status: "approved", endDate: "2026-12-11" }, asOf, false)).toBe(true);
    expect(isDueForReminder({ status: "overdue", endDate: "2026-12-01" }, asOf, false)).toBe(true);
    expect(isDueForReminder({ status: "approved", endDate: "2026-12-12" }, asOf, false)).toBe(false);
    expect(isDueForReminder({ status: "approved", endDate: "2026-12-11" }, asOf, true)).toBe(false);
    expect(isDueForReminder({ status: "returned", endDate: "2026-12-01" }, asOf, false)).toBe(false);
    expect(isDueForReminder({ status: "requested", endDate: "2026-12-01" }, asOf, false)).toBe(false);
  });

  it("is idempotent and does not duplicate the overdue event", () => {
    expect(
      decideOverdueWrite({
        loan: null,
        asOf,
        loanId,
        reminderAlreadyLogged: false,
        overdueAlreadyLogged: false,
      }),
    ).toEqual({ action: "missing" });

    expect(
      decideOverdueWrite({
        loan: { status: "approved", endDate: "2026-12-11" },
        asOf,
        loanId,
        reminderAlreadyLogged: true,
        overdueAlreadyLogged: false,
      }),
    ).toEqual({ action: "duplicate" });

    expect(
      decideOverdueWrite({
        loan: { status: "returned", endDate: "2026-12-01" },
        asOf,
        loanId,
        reminderAlreadyLogged: false,
        overdueAlreadyLogged: false,
      }),
    ).toEqual({ action: "ignored" });

    expect(
      decideOverdueWrite({
        loan: { status: "approved", endDate: "2026-12-12" },
        asOf,
        loanId,
        reminderAlreadyLogged: false,
        overdueAlreadyLogged: false,
      }),
    ).toEqual({ action: "not_overdue" });

    expect(
      decideOverdueWrite({
        loan: { status: "approved", endDate: "2026-12-11" },
        asOf,
        loanId,
        reminderAlreadyLogged: false,
        overdueAlreadyLogged: false,
      }),
    ).toEqual({
      action: "apply",
      markStatusOverdue: true,
      insertOverdueEvent: true,
      reminderKey: "reminder:loan_1:2026-12-12",
      overdueKey: "overdue:loan_1",
    });

    expect(
      decideOverdueWrite({
        loan: { status: "overdue", endDate: "2026-12-11" },
        asOf,
        loanId,
        reminderAlreadyLogged: false,
        overdueAlreadyLogged: true,
      }),
    ).toMatchObject({
      action: "apply",
      markStatusOverdue: false,
      insertOverdueEvent: false,
    });

    expect(
      decideOverdueWrite({
        loan: { status: "approved", endDate: "2026-12-11" },
        asOf,
        loanId,
        reminderAlreadyLogged: false,
        overdueAlreadyLogged: true,
      }),
    ).toMatchObject({
      action: "apply",
      markStatusOverdue: true,
      insertOverdueEvent: false,
    });
  });
});
