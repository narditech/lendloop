import { BLOCKING_LOAN_STATUSES } from "./constants";

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function utcToday(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

export function isIsoDate(value: string): boolean {
  const match = DATE_RE.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

export type DateCheck =
  | { ok: true }
  | { ok: false; reason: "invalid_format" | "start_after_end" | "start_in_past" };

export function validateLoanRange(
  startDate: string,
  endDate: string,
  today: string,
): DateCheck {
  if (!isIsoDate(startDate) || !isIsoDate(endDate) || !isIsoDate(today)) {
    return { ok: false, reason: "invalid_format" };
  }
  if (startDate > endDate) return { ok: false, reason: "start_after_end" };
  if (startDate < today) return { ok: false, reason: "start_in_past" };
  return { ok: true };
}

/** Inclusive calendar ranges. Sharing either endpoint counts as an overlap. */
export function rangesOverlap(
  aStart: string,
  aEnd: string,
  bStart: string,
  bEnd: string,
): boolean {
  return aStart <= bEnd && bStart <= aEnd;
}

export type DatedLoan = {
  id?: string;
  startDate: string;
  endDate: string;
  status: string;
};

export function hasBlockingOverlap(
  candidate: { startDate: string; endDate: string },
  existing: readonly DatedLoan[],
  ignoreId?: string,
): boolean {
  return existing.some((loan) => {
    if (ignoreId && loan.id === ignoreId) return false;
    if (!BLOCKING_LOAN_STATUSES.includes(loan.status as (typeof BLOCKING_LOAN_STATUSES)[number])) {
      return false;
    }
    return rangesOverlap(candidate.startDate, candidate.endDate, loan.startDate, loan.endDate);
  });
}

export function isPastDue(status: string, endDate: string, today: string): boolean {
  return (status === "approved" || status === "overdue") && endDate < today;
}

/** asOf must be today or at most two UTC days behind, never in the future. */
export function isAcceptableAsOf(asOf: string, today: string): boolean {
  if (!isIsoDate(asOf) || !isIsoDate(today)) return false;
  if (asOf > today) return false;
  const asOfMs = Date.parse(`${asOf}T00:00:00Z`);
  const todayMs = Date.parse(`${today}T00:00:00Z`);
  return (todayMs - asOfMs) / 86_400_000 <= 2;
}
