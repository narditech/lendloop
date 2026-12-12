const secret = $env.LENDLOOP_HMAC_SECRET;
const site = String($env.CONVEX_SITE_URL || "").replace(/\/$/, "");
if (!secret || !site) {
  throw new Error("Set LENDLOOP_HMAC_SECRET and CONVEX_SITE_URL on the n8n container");
}
const rawBody = canonicalJson({ op: "list-overdue" });
const timestamp = Math.floor(Date.now() / 1000).toString();
return [
  {
    json: {
      url: `${site}/n8n/overdue`,
      timestamp,
      signature: signBody(secret, timestamp, rawBody),
      rawBody,
    },
  },
];
