import type { AuthConfig } from "convex/server";

/**
 * Clerk's Frontend API URL, set on the Convex deployment:
 * `npx convex env set CLERK_JWT_ISSUER_DOMAIN https://<slug>.clerk.accounts.dev`
 * The Convex integration in the Clerk dashboard issues tokens whose `aud` is `convex`.
 */
export default {
  providers: [
    {
      domain: process.env.CLERK_JWT_ISSUER_DOMAIN!,
      applicationID: "convex",
    },
  ],
} satisfies AuthConfig;
