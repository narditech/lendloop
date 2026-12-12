const secret = $env.LENDLOOP_HMAC_SECRET;
const site = String($env.CONVEX_SITE_URL || "").replace(/\/$/, "");
const rawBody = canonicalJson({
  op: "ack-overdue",
  asOf: $json.asOf,
  loanIds: $json.loanIds || [],
});
const timestamp = Math.floor(Date.now() / 1000).toString();
return [
  {
    json: {
      url: `${site}/n8n/overdue/ack`,
      timestamp,
      signature: signBody(secret, timestamp, rawBody),
      rawBody,
    },
  },
];
