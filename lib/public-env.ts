const PLACEHOLDER_CLERK_KEY = "pk_test_Y2xlcmsucGxhY2Vob2xkZXIuZGV2JA==";
const PLACEHOLDER_CONVEX_URL = "https://placeholder.convex.cloud";

const clerkKey = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL;

export const clerkConfigured = Boolean(clerkKey) && clerkKey !== PLACEHOLDER_CLERK_KEY;
export const convexConfigured = Boolean(convexUrl) && convexUrl !== PLACEHOLDER_CONVEX_URL;

export const CLERK_PUBLISHABLE_KEY = clerkKey && clerkKey.length > 0 ? clerkKey : PLACEHOLDER_CLERK_KEY;
export const CONVEX_URL = convexUrl && convexUrl.length > 0 ? convexUrl : PLACEHOLDER_CONVEX_URL;
