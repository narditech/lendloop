import { CATEGORIES, CONDITIONS, type Category, type Condition } from "./constants";

export type ToolDraft = {
  name: string;
  category: Category;
  condition: Condition;
  description: string;
};

export function validateToolDraft(input: {
  name: string;
  category: string;
  condition: string;
  description: string;
}): { ok: true; value: ToolDraft } | { ok: false; reason: string } {
  const name = input.name.trim();
  const description = input.description.trim();
  if (name.length < 2 || name.length > 80) return { ok: false, reason: "INVALID_NAME" };
  if (description.length < 1 || description.length > 500) {
    return { ok: false, reason: "INVALID_DESCRIPTION" };
  }
  if (!CATEGORIES.includes(input.category as Category)) {
    return { ok: false, reason: "INVALID_CATEGORY" };
  }
  if (!CONDITIONS.includes(input.condition as Condition)) {
    return { ok: false, reason: "INVALID_CONDITION" };
  }
  return {
    ok: true,
    value: {
      name,
      category: input.category as Category,
      condition: input.condition as Condition,
      description,
    },
  };
}

export function dateFailureCode(reason: "invalid_format" | "start_after_end" | "start_in_past"): string {
  if (reason === "start_after_end") return "START_AFTER_END";
  if (reason === "start_in_past") return "START_IN_PAST";
  return "INVALID_DATES";
}
