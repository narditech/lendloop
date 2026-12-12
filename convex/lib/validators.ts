import { v } from "convex/values";

export const categoryValidator = v.union(
  v.literal("Power tools"),
  v.literal("Garden"),
  v.literal("Hand tools"),
  v.literal("Ladders"),
  v.literal("Cleaning"),
  v.literal("Automotive"),
  v.literal("Kitchen"),
  v.literal("Outdoor"),
);

export const conditionValidator = v.union(
  v.literal("excellent"),
  v.literal("good"),
  v.literal("fair"),
  v.literal("worn"),
);

export const toolStatusValidator = v.union(
  v.literal("available"),
  v.literal("lent"),
  v.literal("removed"),
);

export const loanStatusValidator = v.union(
  v.literal("requested"),
  v.literal("approved"),
  v.literal("declined"),
  v.literal("returned"),
  v.literal("overdue"),
);

export const loanEventTypeValidator = v.union(
  v.literal("requested"),
  v.literal("approved"),
  v.literal("declined"),
  v.literal("returned"),
  v.literal("reminder_sent"),
  v.literal("overdue"),
);
