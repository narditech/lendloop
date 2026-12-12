export const CATEGORIES = [
  "Power tools",
  "Garden",
  "Hand tools",
  "Ladders",
  "Cleaning",
  "Automotive",
  "Kitchen",
  "Outdoor",
] as const;

export const CONDITIONS = ["excellent", "good", "fair", "worn"] as const;

export const TOOL_STATUSES = ["available", "lent", "removed"] as const;

export const LOAN_STATUSES = [
  "requested",
  "approved",
  "declined",
  "returned",
  "overdue",
] as const;

export const LOAN_EVENT_TYPES = [
  "requested",
  "approved",
  "declined",
  "returned",
  "reminder_sent",
  "overdue",
] as const;

export const BLOCKING_LOAN_STATUSES = ["approved", "overdue"] as const;

export type Category = (typeof CATEGORIES)[number];
export type Condition = (typeof CONDITIONS)[number];
export type ToolStatus = (typeof TOOL_STATUSES)[number];
export type LoanStatus = (typeof LOAN_STATUSES)[number];
export type LoanEventType = (typeof LOAN_EVENT_TYPES)[number];
export type Role = "admin" | "member";

export const CONDITION_LABELS: Record<Condition, string> = {
  excellent: "Excellent",
  good: "Good",
  fair: "Fair",
  worn: "Worn",
};

export const LOAN_STATUS_LABELS: Record<LoanStatus, string> = {
  requested: "Requested",
  approved: "Approved",
  declined: "Declined",
  returned: "Returned",
  overdue: "Overdue",
};

export const TOOL_STATUS_LABELS: Record<ToolStatus, string> = {
  available: "Available",
  lent: "Out on loan",
  removed: "Removed",
};

export const EVENT_LABELS: Record<LoanEventType, string> = {
  requested: "Requested",
  approved: "Approved",
  declined: "Declined",
  returned: "Returned",
  reminder_sent: "Reminder sent",
  overdue: "Marked overdue",
};
