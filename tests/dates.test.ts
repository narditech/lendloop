import { describe, expect, it } from "vitest";
import {
  hasBlockingOverlap,
  isAcceptableAsOf,
  isIsoDate,
  isPastDue,
  rangesOverlap,
  utcToday,
  validateLoanRange,
} from "../convex/lib/dates";

const TODAY = "2026-12-12";

describe("calendar dates", () => {
  it("accepts real calendar dates and rejects impossible ones", () => {
    expect(isIsoDate("2024-02-29")).toBe(true);
    expect(isIsoDate("2025-02-29")).toBe(false);
    expect(isIsoDate("2026-02-31")).toBe(false);
    expect(isIsoDate("12-12-2026")).toBe(false);
    expect(utcToday(new Date("2026-12-12T23:30:00Z"))).toBe("2026-12-12");
  });

  it("requires start on or after today and start on or before end", () => {
    expect(validateLoanRange("2026-12-12", "2026-12-12", TODAY)).toEqual({ ok: true });
    expect(validateLoanRange("2026-12-13", "2026-12-15", TODAY)).toEqual({ ok: true });
    expect(validateLoanRange("2026-12-11", "2026-12-12", TODAY)).toEqual({
      ok: false,
      reason: "start_in_past",
    });
    expect(validateLoanRange("2026-12-15", "2026-12-14", TODAY)).toEqual({
      ok: false,
      reason: "start_after_end",
    });
    expect(validateLoanRange("2026-13-01", "2026-13-02", TODAY)).toEqual({
      ok: false,
      reason: "invalid_format",
    });
  });
});

describe("overlap", () => {
  it("treats shared endpoints as overlap and a gap as clear", () => {
    expect(rangesOverlap("2026-12-01", "2026-12-02", "2026-12-02", "2026-12-03")).toBe(true);
    expect(rangesOverlap("2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04")).toBe(false);
    expect(rangesOverlap("2026-12-05", "2026-12-10", "2026-12-06", "2026-12-07")).toBe(true);
    expect(rangesOverlap("2026-12-01", "2026-12-01", "2026-12-01", "2026-12-01")).toBe(true);
  });

  it("blocks only approved and overdue loans, and can ignore the loan being decided", () => {
    const existing = [
      { id: "a", startDate: "2026-12-01", endDate: "2026-12-05", status: "approved" },
      { id: "b", startDate: "2026-12-01", endDate: "2026-12-05", status: "requested" },
      { id: "c", startDate: "2026-12-20", endDate: "2026-12-22", status: "overdue" },
      { id: "d", startDate: "2026-12-01", endDate: "2026-12-05", status: "returned" },
      { id: "e", startDate: "2026-12-01", endDate: "2026-12-05", status: "declined" },
    ];
    expect(hasBlockingOverlap({ startDate: "2026-12-05", endDate: "2026-12-06" }, existing)).toBe(true);
    expect(hasBlockingOverlap({ startDate: "2026-12-06", endDate: "2026-12-08" }, existing)).toBe(false);
    expect(hasBlockingOverlap({ startDate: "2026-12-20", endDate: "2026-12-21" }, existing)).toBe(true);
    expect(
      hasBlockingOverlap({ startDate: "2026-12-01", endDate: "2026-12-04" }, existing, "a"),
    ).toBe(false);
  });
});

describe("past due and asOf", () => {
  it("is past due the day after the end date", () => {
    expect(isPastDue("approved", "2026-12-11", TODAY)).toBe(true);
    expect(isPastDue("approved", "2026-12-12", TODAY)).toBe(false);
    expect(isPastDue("requested", "2026-12-01", TODAY)).toBe(false);
    expect(isPastDue("overdue", "2026-12-01", TODAY)).toBe(true);
  });

  it("accepts today and the previous two days", () => {
    expect(isAcceptableAsOf("2026-12-12", TODAY)).toBe(true);
    expect(isAcceptableAsOf("2026-12-10", TODAY)).toBe(true);
    expect(isAcceptableAsOf("2026-12-09", TODAY)).toBe(false);
    expect(isAcceptableAsOf("2026-12-13", TODAY)).toBe(false);
    expect(isAcceptableAsOf("nope", TODAY)).toBe(false);
  });
});
