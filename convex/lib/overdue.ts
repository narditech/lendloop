export function reminderKey(loanId: string, asOf: string): string {
  return `reminder:${loanId}:${asOf}`;
}

export function overdueStatusKey(loanId: string): string {
  return `overdue:${loanId}`;
}

export function isDueForReminder(
  loan: { status: string; endDate: string },
  asOf: string,
  reminderAlreadyLogged: boolean,
): boolean {
  if (reminderAlreadyLogged) return false;
  if (loan.status !== "approved" && loan.status !== "overdue") return false;
  return loan.endDate < asOf;
}

export type OverdueDecision =
  | { action: "missing" }
  | { action: "duplicate" }
  | { action: "ignored" }
  | { action: "not_overdue" }
  | {
      action: "apply";
      markStatusOverdue: boolean;
      insertOverdueEvent: boolean;
      reminderKey: string;
      overdueKey: string;
    };

export function decideOverdueWrite(input: {
  loan: { status: string; endDate: string } | null;
  asOf: string;
  loanId: string;
  reminderAlreadyLogged: boolean;
  overdueAlreadyLogged: boolean;
}): OverdueDecision {
  if (!input.loan) return { action: "missing" };
  if (input.reminderAlreadyLogged) return { action: "duplicate" };
  if (input.loan.status !== "approved" && input.loan.status !== "overdue") {
    return { action: "ignored" };
  }
  if (!(input.loan.endDate < input.asOf)) return { action: "not_overdue" };
  const wasApproved = input.loan.status === "approved";
  return {
    action: "apply",
    markStatusOverdue: wasApproved,
    insertOverdueEvent: wasApproved && !input.overdueAlreadyLogged,
    reminderKey: reminderKey(input.loanId, input.asOf),
    overdueKey: overdueStatusKey(input.loanId),
  };
}
