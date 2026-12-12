/**
 * Lets `next dev` and `next build` boot without a Clerk or Convex account.
 * Real keys in the environment always win. These placeholders cannot sign anyone in.
 */
const publishable = "pk_test_Y2xlcmsucGxhY2Vob2xkZXIuZGV2JA==";
const secret = "sk_test_ci_only_not_a_real_clerk_secret";

if (!process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY) {
  process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY = publishable;
}
if (!process.env.CLERK_SECRET_KEY) {
  process.env.CLERK_SECRET_KEY = secret;
}
if (!process.env.NEXT_PUBLIC_CONVEX_URL) {
  process.env.NEXT_PUBLIC_CONVEX_URL = "https://placeholder.convex.cloud";
}
