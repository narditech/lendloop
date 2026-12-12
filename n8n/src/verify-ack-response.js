const secret = $env.LENDLOOP_HMAC_SECRET;
const item = $input.first().json;
const headers = item.headers || {};
const timestamp = headerValue(headers, "x-lendloop-timestamp");
const signature = headerValue(headers, "x-lendloop-signature").trim().toLowerCase();
const parsed = item.body;
const raw = typeof parsed === "string" ? parsed : canonicalJson(parsed);
if (!/^\d{10}$/.test(timestamp) || Math.abs(Date.now() - Number(timestamp) * 1000) > MAX_SKEW_MS) {
  throw new Error("stale_or_invalid_timestamp");
}
const expected = signBody(secret, timestamp, raw);
if (!timingSafeEqual(expected, signature)) throw new Error("bad_signature");
const payload = typeof parsed === "string" ? JSON.parse(parsed) : parsed;
if (!payload || payload.event !== "loans.overdue_ack") throw new Error("unexpected_payload");
console.log(
  JSON.stringify({
    msg: "lendloop.overdue_ack",
    applied: payload.applied,
    duplicates: payload.duplicates,
  }),
);
return [{ json: { ok: true, applied: payload.applied, duplicates: payload.duplicates } }];
