import { LOAN_STATUS_LABELS, TOOL_STATUS_LABELS, type LoanStatus, type ToolStatus } from "@/convex/lib/constants";
import { Pill } from "@/components/ui";

export function ToolStatusPill({ status }: { status: ToolStatus }) {
  const tone = status === "available" ? "pine" : status === "lent" ? "amber" : "neutral";
  return <Pill tone={tone}>{TOOL_STATUS_LABELS[status]}</Pill>;
}

export function LoanStatusPill({ status, pastDue }: { status: LoanStatus; pastDue?: boolean }) {
  if (pastDue && status !== "returned" && status !== "declined") {
    return <Pill tone="oxide">{status === "overdue" ? "Overdue" : "Past due"}</Pill>;
  }
  const tone = status === "approved" || status === "returned" ? "pine" : status === "declined" ? "neutral" : "amber";
  return <Pill tone={status === "overdue" ? "oxide" : tone}>{LOAN_STATUS_LABELS[status]}</Pill>;
}

export function TrustedBadge() {
  return <Pill tone="pine">Trusted lender</Pill>;
}
