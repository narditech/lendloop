const MESSAGES: Record<string, string> = {
  UNAUTHENTICATED: "Sign in to do that.",
  UNPROVISIONED: "Your profile is still being created. Refresh in a moment.",
  FORBIDDEN: "You don't have permission to do that.",
  NOT_FOUND: "That listing or loan is no longer here.",
  INVALID_NAME: "Give the tool a name between 2 and 80 characters.",
  INVALID_DESCRIPTION: "Add a short description, up to 500 characters.",
  INVALID_CATEGORY: "Pick a category from the list.",
  INVALID_CONDITION: "Pick a condition from the list.",
  INVALID_DATES: "Those dates are not valid.",
  START_AFTER_END: "The return date has to be on or after the pickup date.",
  START_IN_PAST: "The pickup date can't be in the past.",
  OWN_TOOL: "You can't borrow a tool you listed.",
  OVERLAP: "Those dates overlap a loan that's already approved.",
  DUPLICATE_REQUEST: "You already asked for this tool on those dates.",
  INVALID_STATE: "That loan can't be changed from its current state.",
  ACTIVE_LOAN: "Return the active loan before removing this listing.",
  MISSING_HMAC_SECRET: "The signing secret is not configured.",
};

export function errorText(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  for (const [code, text] of Object.entries(MESSAGES)) {
    if (message.includes(code)) return text;
  }
  return "Something went wrong. Try again in a moment.";
}
