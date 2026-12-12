# Production

How I would run LendLoop past a laptop. This is the longer version of the production note in the README.

## Deploy

Three pieces, three hosts.

1. **Next.js on Vercel.** Connect the GitHub repo. Set the Clerk and `NEXT_PUBLIC_CONVEX_URL` variables from `.env.example`. The board layout is dynamic because it asks Clerk who is signed in, so I would not try to statically cache those routes.
2. **Convex production.** `npx convex deploy` after `npx convex env set` for `CLERK_JWT_ISSUER_DOMAIN`, `LENDLOOP_HMAC_SECRET`, `N8N_LOAN_REQUESTED_WEBHOOK_URL`, and `LENDLOOP_ADMIN_CLERK_IDS`. Use the production Clerk instance's Frontend API URL, not the development one. `convex/convex.config.ts` declares the required variables so a deploy fails early when one is missing.
3. **n8n on a small VM, or n8n Cloud.** Put it behind HTTPS. Import the three workflows in `n8n/workflows/`, set the error workflow on the other two, and activate them. The container needs `LENDLOOP_HMAC_SECRET` (the same value as Convex), `CONVEX_SITE_URL` (the `*.convex.site` URL), and `N8N_ENCRYPTION_KEY`.

Convex actions run in Convex's cloud. They cannot call `http://localhost:5678`. For a full local loop I would put a tunnel in front of Docker, or point `N8N_LOAN_REQUESTED_WEBHOOK_URL` at a hosted n8n. The other direction is easier: a local n8n can call a Convex HTTP action, because that URL is already public.

Clerk production needs the same Convex integration as development, so the session token's audience stays `convex`. Set the sign-in and sign-up URLs to `/sign-in` and `/sign-up`.

## Secret rotation

`LENDLOOP_HMAC_SECRET` has to change in Convex and in n8n in the same minute. There is no dual-key window. I would rotate during a quiet hour, set the new value on Convex, restart n8n with the new value, and then send one signed overdue list call to confirm a 200. Old signatures fail closed, which is what I want, and in-flight retries from before the rotation will 401.

`N8N_ENCRYPTION_KEY` is different. n8n uses it to encrypt credentials at rest. Changing it without a re-encryption plan makes the existing volume unreadable. I would treat it as stable for the life of that volume, and back the volume up before any change.

Clerk keys rotate in the Clerk dashboard and then in Vercel. Convex does not hold the Clerk secret. It holds the issuer domain, which changes if you create a new Clerk instance, not when you rotate a key.

I would not put a real secret in GitHub Actions. CI builds with placeholders.

## Monitoring and alerting

- **Convex dashboard logs.** The notification action logs `lendloop.notify_sent` or `lendloop.notify_skipped` with the loan id only. A thrown `MISSING_HMAC_SECRET` or a string of `n8n_status_5xx` errors means the webhook path is broken.
- **n8n executions.** The error workflow logs `lendloop.workflow_failed` with the workflow name, execution id, last node, and error message. It deliberately does not log the body. On a VM I would ship container stdout to whatever log store the rest of the team uses, and alert on that message.
- **Vercel.** Function errors and Clerk middleware failures.
- **A synthetic check.** `POST /n8n/overdue` with no signature should return 401. That tells me the endpoint is up and still refusing unsigned traffic. I would not have the probe send a valid signature on a timer, because a valid list call is a real read.

I would page on a sustained failure of the daily overdue workflow. A missed morning is how a loan stays `approved` after its end date. The UI already shows "Past due" from the date alone, so a neighbor still sees the truth, but the activity log will not grow a reminder until the write-back lands.

## Rate limiting

I did not ship a limiter. Before a public launch I would add the Convex rate-limiter component on `loans.request`, `tools.create`, and both HTTP actions, keyed by the authenticated user or, for n8n, by a shared caller id plus the source IP Convex exposes. Clerk's bot protection covers the sign-in forms. n8n's webhook is unauthenticated except for the HMAC, so the signature check is the gate, and a limiter would be the backstop against a stolen secret being used to poll the overdue list.

## Backups

- Convex: `npx convex export` on a schedule, and the managed backups on the plan I was actually paying for. An export is the copy I can restore into a fresh deployment.
- n8n: snapshot the Docker volume. That volume holds execution history and the encryption key's ciphertext. The workflow JSON is already in Git, which is the source I would re-import from.
- Clerk user data stays with Clerk. I would not build a second copy of emails.

A restore drill matters more than the export job. I would restore into a preview deployment once, run the seed, and confirm an admin can still read a loan.

## What I would do next

In roughly this order:

1. Paginate the catalog, the loan lists, and the overdue fetch. The HTTP action already caps a page at 100 and returns `truncated`.
2. A neighborhood time zone, so "today" matches the block rather than UTC.
3. Rate limits, as above.
4. A second HMAC key during rotation, accepted for a short overlap.
5. A nonce table for the five-minute replay window on the read endpoint.
6. Email that does not put an address in the webhook. n8n would resolve `ownerId` against a directory the operator controls, or a Convex action would send through a provider using the address Clerk already has. The log node stays the default.
7. An admin audit log for "marked trusted" and "removed listing", separate from the loan activity.
8. Photos in Convex file storage, with signed URLs, still absent from the public payload.
9. A Playwright smoke against a preview deployment. CI cannot do that without real keys, and I don't want fake keys that pretend to be a login.
