import { canonicalJson, signPayload } from "../convex/lib/hmac";

const secret = process.env.LENDLOOP_HMAC_SECRET;
const payloadArg = process.argv[2];

if (!secret || !payloadArg) {
  console.error("Usage: LENDLOOP_HMAC_SECRET=... npm run sign -- '{\"op\":\"list-overdue\"}'");
  process.exit(1);
}

const body = canonicalJson(JSON.parse(payloadArg) as unknown);
const timestamp = Math.floor(Date.now() / 1000).toString();
const signature = await signPayload(secret, timestamp, body);

process.stdout.write(`X-LendLoop-Timestamp: ${timestamp}\nX-LendLoop-Signature: ${signature}\n${body}\n`);
