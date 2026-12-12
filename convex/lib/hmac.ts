export const SIGNATURE_MAX_SKEW_MS = 5 * 60 * 1000;

export type VerifyResult =
  | { ok: true }
  | {
      ok: false;
      reason:
        | "missing_secret"
        | "invalid_timestamp"
        | "stale_timestamp"
        | "bad_signature";
    };

function sortValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortValue);
  if (value && typeof value === "object") {
    const source = value as Record<string, unknown>;
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(source).sort()) {
      const child = source[key];
      if (child !== undefined) sorted[key] = sortValue(child);
    }
    return sorted;
  }
  return value;
}

/** Stable JSON so both sides sign the same bytes after a parse/serialize round trip. */
export function canonicalJson(value: unknown): string {
  return JSON.stringify(sortValue(value));
}

function toHex(buffer: ArrayBuffer): string {
  return [...new Uint8Array(buffer)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

/**
 * Constant-time string compare. Walks the longer input so a length mismatch
 * does not return on the first byte. Equal-length digests never exit early.
 */
export function constantTimeEqual(a: string, b: string): boolean {
  const encoder = new TextEncoder();
  const left = encoder.encode(a);
  const right = encoder.encode(b);
  const length = Math.max(left.length, right.length);
  let diff = left.length === right.length ? 0 : 1;
  for (let index = 0; index < length; index += 1) {
    const leftByte = index < left.length ? left[index]! : 0;
    const rightByte = index < right.length ? right[index]! : 0;
    diff |= leftByte ^ rightByte;
  }
  return diff === 0;
}

export async function signPayload(secret: string, timestamp: string, body: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signed = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(`${timestamp}.${body}`),
  );
  return toHex(signed);
}

export async function verifySignature(input: {
  secret: string | undefined;
  timestamp: string;
  body: string;
  signature: string;
  nowMs?: number;
  maxSkewMs?: number;
}): Promise<VerifyResult> {
  if (!input.secret) return { ok: false, reason: "missing_secret" };
  if (!/^\d{10}$/.test(input.timestamp)) return { ok: false, reason: "invalid_timestamp" };
  const now = input.nowMs ?? Date.now();
  const skew = input.maxSkewMs ?? SIGNATURE_MAX_SKEW_MS;
  const timestampMs = Number(input.timestamp) * 1000;
  if (Math.abs(now - timestampMs) > skew) return { ok: false, reason: "stale_timestamp" };
  const provided = input.signature.trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(provided)) return { ok: false, reason: "bad_signature" };
  const expected = await signPayload(input.secret, input.timestamp, input.body);
  if (!constantTimeEqual(expected, provided)) return { ok: false, reason: "bad_signature" };
  return { ok: true };
}

export async function postSignedJson(options: {
  url: string;
  payload: unknown;
  secret: string;
  fetchImpl?: typeof fetch;
  delaysMs?: number[];
  sleep?: (ms: number) => Promise<void>;
}): Promise<void> {
  const body = canonicalJson(options.payload);
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const signature = await signPayload(options.secret, timestamp, body);
  const fetchImpl = options.fetchImpl ?? fetch;
  const delays = options.delaysMs ?? [0, 500, 1500, 4500];
  const sleep = options.sleep ?? ((ms: number) => new Promise((resolve) => setTimeout(resolve, ms)));
  let lastError: unknown;
  for (let attempt = 0; attempt < delays.length; attempt += 1) {
    const wait = delays[attempt] ?? 0;
    if (wait > 0) await sleep(wait);
    try {
      const response = await fetchImpl(options.url, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-lendloop-timestamp": timestamp,
          "x-lendloop-signature": signature,
        },
        body,
      });
      if (response.ok) return;
      if (response.status < 500 && response.status !== 429) {
        throw new Error(`n8n_rejected_${response.status}`);
      }
      lastError = new Error(`n8n_status_${response.status}`);
    } catch (error) {
      if (error instanceof Error && error.message.startsWith("n8n_rejected_")) throw error;
      lastError = error;
    }
  }
  throw lastError instanceof Error ? lastError : new Error("n8n_unreachable");
}
