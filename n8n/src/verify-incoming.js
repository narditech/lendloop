const secret = $env.LENDLOOP_HMAC_SECRET;
if (!secret) {
  throw new Error("LENDLOOP_HMAC_SECRET is not set on the n8n container");
}

const item = $input.first();
const headers = item.json.headers || {};
const timestamp = headerValue(headers, "x-lendloop-timestamp");
const signature = headerValue(headers, "x-lendloop-signature").trim().toLowerCase();

let raw;
try {
  raw = await this.helpers.getBinaryDataBuffer(0, "data");
} catch (error) {
  return [{ json: { valid: false, reason: "missing_raw_body" } }];
}

if (!/^\d{10}$/.test(timestamp)) {
  return [{ json: { valid: false, reason: "invalid_timestamp" } }];
}
if (Math.abs(Date.now() - Number(timestamp) * 1000) > MAX_SKEW_MS) {
  return [{ json: { valid: false, reason: "stale_timestamp" } }];
}

const expected = crypto.createHmac("sha256", secret).update(`${timestamp}.`).update(raw).digest("hex");
if (!/^[0-9a-f]{64}$/.test(signature) || !timingSafeEqual(expected, signature)) {
  return [{ json: { valid: false, reason: "bad_signature" } }];
}

let payload;
try {
  payload = JSON.parse(raw.toString("utf8"));
} catch (error) {
  return [{ json: { valid: false, reason: "invalid_json" } }];
}
if (!payload || payload.event !== "loan.requested") {
  return [{ json: { valid: false, reason: "unexpected_event" } }];
}

return [{ json: { valid: true, payload } }];
