# Security and privacy

This is the longer note behind the security section of the README. I wrote the rules so a reviewer can see where a check lives, not only that a button is hidden.

## Who is allowed to do what

Clerk proves who is signed in. Convex decides what that person may do.

Every query and mutation that reads or writes a tool, loan, or user starts by loading the Clerk identity (`ctx.auth.getUserIdentity()`) and the matching row in `users`. There is no client-supplied user id. The role on that row is `admin` or `member`. A member becomes an admin only when their Clerk user id is listed in `LENDLOOP_ADMIN_CLERK_IDS` on the Convex deployment. The client cannot set its own role.

| Action | Who |
| --- | --- |
| See the public catalog (name and category of available tools) | Anyone, including signed-out visitors |
| Create or edit their own listing | The signed-in owner |
| Remove a listing | The owner, or an admin |
| Request a tool | A signed-in user who does not own it |
| Approve, decline, or mark returned | The owner of that tool |
| Read one loan and its activity | The owner, the borrower, or an admin |
| Read every loan, every lender, every listing | Admin |
| Mark a trusted lender | Admin |

An admin does not get to approve someone else's loan. I kept that with the owner on purpose. Removing a listing is blocked while an approved or overdue loan is still open, so an admin cannot erase the record out from under an active borrow.

The Next.js board layout calls Clerk's `auth.protect()`, so a signed-out visitor is redirected before the page renders. That is a convenience. The Convex functions are the boundary. I covered the anonymous and member cases with `convex-test` in `tests/board.test.ts`.

## What leaves the browser

The public query `tools.listPublic` returns exactly `{ name, category }`. It does not return an id, a description, a condition, or anything about the owner. `toPublicTool` is the only mapper, and a unit test fails if another key appears.

Signed-in views add what a neighbor needs to borrow: condition, description, the lender's first name, and the trusted-lender flag. They do not include email, phone, or the Clerk id. I do not store email in Convex at all. Clerk keeps it.

The admin list uses full names, because an admin has to recognize who they are marking as trusted. That query is admin-only.

Webhook payloads in both directions carry ids, the tool name, calendar dates, and first names. They do not carry email or phone. The loan-requested event is `loan.requested`. The overdue calls are `list-overdue` and `ack-overdue`, so a body signed for one endpoint does not validate as the other.

## HMAC, both ways

The signed string is `timestamp + "." + body`.

- Algorithm: HMAC-SHA256, hex.
- Headers: `X-LendLoop-Timestamp` (Unix seconds, exactly 10 digits) and `X-LendLoop-Signature`.
- The body Convex sends is canonical JSON: object keys sorted, no extra whitespace. n8n hashes the raw webhook bytes. When n8n's HTTP node has already parsed a response, it canonicalizes again and checks that. Both sides share the same ordering rules.
- Comparison does not return on the first differing byte. In Convex I walk the whole input with XOR. In n8n I use `crypto.timingSafeEqual`, and on a length mismatch I still compare the buffer with itself before returning false.
- Timestamps more than five minutes off are rejected. That stops a captured request from being replayed later.
- A missing secret fails closed. Convex will not send an unsigned webhook, and it will not answer the overdue endpoints.

A replay inside the five-minute window is still possible. I did not add a nonce store. The write path does not need one to stay correct: the overdue ack is idempotent (below). The notification workflow remembers `loanId:requested` in n8n static data and will not log the same request twice. I would add a short-lived nonce table before I called this production-hard against a determined replay.

## Idempotent overdue write-back

n8n may retry. The ack mutation derives keys itself. It does not trust a key sent by the caller.

- `reminder:<loanId>:<asOf>` is the reminder for that loan on that UTC day. If the event already exists, the mutation changes nothing.
- `overdue:<loanId>` is written once, when an approved loan first becomes overdue. A later day's reminder does not insert another overdue event.

`asOf` has to be today or at most two UTC days behind. A future date is rejected. The loan is overdue only when `endDate` is before `asOf`, so the return day itself is still a valid borrow.

## Secrets

| Secret | Where it lives | Where it must not live |
| --- | --- | --- |
| `CLERK_SECRET_KEY` | `.env.local`, Vercel | Git, client bundle, webhooks |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | `.env.local`, Vercel | It is public by design |
| `CLERK_JWT_ISSUER_DOMAIN` | Convex env | The Next.js bundle |
| `LENDLOOP_HMAC_SECRET` | Convex env and the n8n container env | Workflow JSON, git, webhook bodies |
| `N8N_ENCRYPTION_KEY` | `.env.local`, the n8n host | Git |
| `LENDLOOP_ADMIN_CLERK_IDS` | Convex env | The client |

`.env.example` lists every name. `.gitignore` ignores `.env` and `.env.local`. CI uses a format-valid Clerk publishable key and a dummy secret so `next build` can compile. Those values cannot sign in a user.

n8n Code nodes read `LENDLOOP_HMAC_SECRET` from the container environment. The compose file does not inline a secret. Importing the workflow JSON does not import a credential.

## Other limits I want on the record

- The overdue HTTP actions accept a body up to 64 KB and at most 100 loan ids.
- There is no application-level rate limit yet. See `docs/PRODUCTION.md`.
- Loan dates are UTC calendar dates. A neighbor just west of midnight UTC can be a day off from the server. I would store the neighborhood's time zone before a real launch.
- Convex scheduled functions retry the notification action if n8n is down. The action itself also retries with backoff (immediately, then 0.5s, 1.5s, 4.5s) and does not retry a 4xx other than 429. n8n's HTTP nodes retry up to four times with a fixed 3 second wait. n8n's node does not grow the delay. I used the node's retry because that is the control a reviewer can see on the HTTP node, and I noted the difference here rather than pretending it is exponential.
- The public catalog and the admin lists call `.collect()`. That is fine for a block. It is not fine for a city. I would paginate before either list could grow without a bound.
