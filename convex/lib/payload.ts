export const PUBLIC_TOOL_KEYS = ["name", "category"] as const;

export const LOAN_REQUESTED_KEYS = [
  "event",
  "loanId",
  "toolId",
  "toolName",
  "ownerFirstName",
  "borrowerFirstName",
  "startDate",
  "endDate",
] as const;

export const OVERDUE_LOAN_KEYS = [
  "loanId",
  "toolName",
  "ownerFirstName",
  "borrowerFirstName",
  "endDate",
  "idempotencyKey",
] as const;

export function toPublicTool(tool: { name: string; category: string }) {
  return { name: tool.name, category: tool.category };
}

export function buildLoanRequestedPayload(input: {
  loanId: string;
  toolId: string;
  toolName: string;
  ownerFirstName: string;
  borrowerFirstName: string;
  startDate: string;
  endDate: string;
}) {
  return {
    event: "loan.requested" as const,
    loanId: input.loanId,
    toolId: input.toolId,
    toolName: input.toolName,
    ownerFirstName: input.ownerFirstName,
    borrowerFirstName: input.borrowerFirstName,
    startDate: input.startDate,
    endDate: input.endDate,
  };
}

export function buildListOverdueBody() {
  return { op: "list-overdue" as const };
}

export function buildAckOverdueBody(asOf: string, loanIds: readonly string[]) {
  return {
    op: "ack-overdue" as const,
    asOf,
    loanIds: [...loanIds],
  };
}

export function buildOverdueLoan(input: {
  loanId: string;
  toolName: string;
  ownerFirstName: string;
  borrowerFirstName: string;
  endDate: string;
  idempotencyKey: string;
}) {
  return {
    loanId: input.loanId,
    toolName: input.toolName,
    ownerFirstName: input.ownerFirstName,
    borrowerFirstName: input.borrowerFirstName,
    endDate: input.endDate,
    idempotencyKey: input.idempotencyKey,
  };
}

const CONTACT_KEYS = ["email", "phone", "phoneNumber", "clerkId"];

export function payloadHasContactFields(value: unknown): boolean {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  return CONTACT_KEYS.some((key) => key in record);
}
