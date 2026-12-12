import { describe, expect, it } from "vitest";
import {
  canonicalJson,
  constantTimeEqual,
  postSignedJson,
  signPayload,
  verifySignature,
} from "../convex/lib/hmac";

const SECRET = "test-secret";
const NOW = Date.parse("2026-12-12T15:00:00Z");
const TIMESTAMP = String(Math.floor(NOW / 1000));

describe("canonicalJson", () => {
  it("sorts keys and preserves array order", () => {
    expect(canonicalJson({ b: 1, a: { d: 2, c: [3, 1] } })).toBe(
      canonicalJson({ a: { c: [3, 1], d: 2 }, b: 1 }),
    );
    expect(canonicalJson({ b: 1, a: 2 })).toBe('{"a":2,"b":1}');
  });

  it("drops undefined fields", () => {
    expect(canonicalJson({ a: 1, b: undefined })).toBe('{"a":1}');
  });
});

describe("constantTimeEqual", () => {
  it("accepts equal strings and rejects mismatches without throwing", () => {
    expect(constantTimeEqual("abc", "abc")).toBe(true);
    expect(constantTimeEqual("", "")).toBe(true);
    expect(constantTimeEqual("abc", "abd")).toBe(false);
    expect(constantTimeEqual("abc", "abcd")).toBe(false);
    expect(constantTimeEqual("abcd", "abc")).toBe(false);
  });
});

describe("sign and verify", () => {
  it("round-trips a payload and rejects tampering, the wrong secret, and a stale timestamp", async () => {
    const body = canonicalJson({ op: "list-overdue" });
    const signature = await signPayload(SECRET, TIMESTAMP, body);
    expect(signature).toMatch(/^[0-9a-f]{64}$/);
    await expect(
      verifySignature({ secret: SECRET, timestamp: TIMESTAMP, body, signature, nowMs: NOW }),
    ).resolves.toEqual({ ok: true });
    await expect(
      verifySignature({
        secret: SECRET,
        timestamp: TIMESTAMP,
        body,
        signature: signature.toUpperCase(),
        nowMs: NOW,
      }),
    ).resolves.toEqual({ ok: true });
    await expect(
      verifySignature({
        secret: SECRET,
        timestamp: TIMESTAMP,
        body: `${body} `,
        signature,
        nowMs: NOW,
      }),
    ).resolves.toEqual({ ok: false, reason: "bad_signature" });
    await expect(
      verifySignature({
        secret: "other-secret",
        timestamp: TIMESTAMP,
        body,
        signature,
        nowMs: NOW,
      }),
    ).resolves.toEqual({ ok: false, reason: "bad_signature" });
    await expect(
      verifySignature({
        secret: SECRET,
        timestamp: TIMESTAMP,
        body,
        signature,
        nowMs: NOW + 6 * 60 * 1000,
      }),
    ).resolves.toEqual({ ok: false, reason: "stale_timestamp" });
    await expect(
      verifySignature({
        secret: SECRET,
        timestamp: TIMESTAMP,
        body,
        signature,
        nowMs: NOW - 6 * 60 * 1000,
      }),
    ).resolves.toEqual({ ok: false, reason: "stale_timestamp" });
  });

  it("rejects a missing secret, a short timestamp, and a short signature", async () => {
    await expect(
      verifySignature({ secret: undefined, timestamp: TIMESTAMP, body: "{}", signature: "ab", nowMs: NOW }),
    ).resolves.toEqual({ ok: false, reason: "missing_secret" });
    await expect(
      verifySignature({ secret: SECRET, timestamp: "123", body: "{}", signature: "ab", nowMs: NOW }),
    ).resolves.toEqual({ ok: false, reason: "invalid_timestamp" });
    await expect(
      verifySignature({ secret: SECRET, timestamp: TIMESTAMP, body: "{}", signature: "abcd", nowMs: NOW }),
    ).resolves.toEqual({ ok: false, reason: "bad_signature" });
  });

  it("accepts a timestamp inside the five minute window", async () => {
    const body = "{}";
    const signature = await signPayload(SECRET, TIMESTAMP, body);
    await expect(
      verifySignature({
        secret: SECRET,
        timestamp: TIMESTAMP,
        body,
        signature,
        nowMs: NOW + 4 * 60 * 1000,
      }),
    ).resolves.toEqual({ ok: true });
  });
});

describe("postSignedJson", () => {
  it("retries server errors with the recorded backoff and then succeeds", async () => {
    const waits: number[] = [];
    const bodies: string[] = [];
    let calls = 0;
    const fetchImpl: typeof fetch = async (_url, init) => {
      calls += 1;
      bodies.push(String(init?.body));
      const headers = new Headers(init?.headers);
      expect(headers.get("x-lendloop-signature")).toMatch(/^[0-9a-f]{64}$/);
      expect(headers.get("x-lendloop-timestamp")).toMatch(/^\d{10}$/);
      if (calls < 3) return new Response("nope", { status: 503 });
      return new Response("ok", { status: 200 });
    };
    await postSignedJson({
      url: "https://n8n.example/webhook",
      payload: { event: "loan.requested", loanId: "loan_1" },
      secret: SECRET,
      fetchImpl,
      delaysMs: [0, 10, 30],
      sleep: async (ms) => {
        waits.push(ms);
      },
    });
    expect(calls).toBe(3);
    expect(waits).toEqual([10, 30]);
    expect(new Set(bodies).size).toBe(1);
  });

  it("does not retry a rejected signature", async () => {
    let calls = 0;
    const fetchImpl: typeof fetch = async () => {
      calls += 1;
      return new Response("unauthorized", { status: 401 });
    };
    await expect(
      postSignedJson({
        url: "https://n8n.example/webhook",
        payload: { op: "list-overdue" },
        secret: SECRET,
        fetchImpl,
        delaysMs: [0, 10, 30],
        sleep: async () => undefined,
      }),
    ).rejects.toThrow("n8n_rejected_401");
    expect(calls).toBe(1);
  });
});
