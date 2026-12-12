import { defineApp } from "convex/server";
import { v } from "convex/values";

const app = defineApp({
  env: {
    CLERK_JWT_ISSUER_DOMAIN: v.string(),
    LENDLOOP_HMAC_SECRET: v.string(),
    N8N_LOAN_REQUESTED_WEBHOOK_URL: v.optional(v.string()),
    LENDLOOP_ADMIN_CLERK_IDS: v.optional(v.string()),
  },
});

export default app;
