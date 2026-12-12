import { canonicalJson, signPayload, verifySignature } from "./hmac";

const MAX_BODY_BYTES = 65_536;

export async function verifyIncoming(
  request: Request,
  secret: string | undefined,
  nowMs = Date.now(),
): Promise<{ ok: true; json: unknown; raw: string } | { ok: false; status: number; error: string }> {
  if (!secret) return { ok: false, status: 500, error: "misconfigured" };
  const timestamp = request.headers.get("x-lendloop-timestamp") ?? "";
  const signature = request.headers.get("x-lendloop-signature") ?? "";
  const raw = await request.text();
  if (raw.length > MAX_BODY_BYTES) return { ok: false, status: 413, error: "payload_too_large" };
  const verified = await verifySignature({ secret, timestamp, body: raw, signature, nowMs });
  if (!verified.ok) return { ok: false, status: 401, error: verified.reason };
  if (raw.length === 0) return { ok: true, json: {}, raw };
  try {
    return { ok: true, json: JSON.parse(raw) as unknown, raw };
  } catch {
    return { ok: false, status: 400, error: "invalid_json" };
  }
}

export async function signedJson(payload: unknown, secret: string, status = 200): Promise<Response> {
  const body = canonicalJson(payload);
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const signature = await signPayload(secret, timestamp, body);
  return new Response(body, {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "x-lendloop-timestamp": timestamp,
      "x-lendloop-signature": signature,
    },
  });
}

export function unsignedJson(payload: unknown, status: number): Response {
  return new Response(canonicalJson(payload), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });
}

export async function jsonReply(
  payload: unknown,
  status: number,
  secret: string | undefined,
): Promise<Response> {
  if (!secret) return unsignedJson(payload, status);
  return await signedJson(payload, secret, status);
}
