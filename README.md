# LendLoop

LendLoop is a neighborhood tool-lending board. A neighbor lists a drill they already own, someone on the block asks to borrow it for a few days, and the owner approves, declines, or later marks it returned. I built it as a full-stack take-home: Next.js for the UI, Clerk for sign-in, Convex for the data and the authorization, and n8n for the two automations that should not live in the request path.

## Features

- A public landing page. The tagline, a sign-in button, and a read-only list of available tools that shows only the name and the category.
- Signed-in neighbors can list a tool (name, category, condition, description), filter the board by category and availability, and request a loan for a date range.
- The owner approves or declines incoming requests, and marks a lent tool returned. A borrower cannot do those things, and nobody can borrow their own tool.
- My listings, my requests, incoming requests, and a loan page with an activity log: requested, approved, declined, returned, reminder sent, overdue.
- An admin can remove any listing, read every loan, and mark a user as a trusted lender. The badge shows on that person's listings. Admins still cannot approve someone else's loan.
- Date rules: the pickup is not in the past, the pickup is on or before the return, and two approved loans on the same tool cannot overlap.
- When a loan is requested, Convex signs a webhook and n8n logs it. Once a day, n8n asks Convex for overdue loans, logs a reminder, and writes the status back. Both directions are HMAC-signed. Write-backs are idempotent.

## Architecture

The browser talks to Next.js. Next.js talks to Clerk for the session and to Convex for every read and write. Convex is the only component that decides whether a user may do a thing. n8n is a separate process. It never sees a Clerk token. It authenticates with the shared HMAC secret.

```mermaid
flowchart LR
  browser[Browser]
  next[Next.js App Router]
  clerk[Clerk]
  convex[Convex]
  n8n[n8n]

  browser --> next
  next --> clerk
  next --> convex
  clerk -->|session JWT, audience convex| convex
  convex -->|signed webhook| n8n
  n8n -->|signed HTTP| convex
```

A request notification. The mutation commits the loan first, then schedules the webhook, so a slow n8n does not fail the neighbor's click. If the webhook URL is unset, the action logs `lendloop.notify_skipped` and returns. Local development works before Docker is up.

```mermaid
sequenceDiagram
  participant Neighbor
  participant Next as Next.js
  participant Convex
  participant n8n

  Neighbor->>Next: Request tool for a date range
  Next->>Convex: loans.request
  Convex->>Convex: Identity, role, dates, overlap
  Convex->>Convex: Insert loan and requested event
  Convex-->>Next: loan id
  Convex->>n8n: POST webhook, HMAC over timestamp and body
  n8n->>n8n: Code node verifies signature and freshness
  n8n->>n8n: Log the request once per loan
  n8n-->>Convex: 200
```

The daily overdue pass. n8n calls Convex. Convex does not call n8n. That keeps the cron outside the database and lets the write-back be its own signed call.

```mermaid
sequenceDiagram
  participant Cron as n8n schedule
  participant n8n
  participant Convex

  Cron->>n8n: 08:00 UTC
  n8n->>Convex: POST /n8n/overdue, signed
  Convex->>Convex: Verify HMAC, list due loans
  Convex-->>n8n: Signed payload, first names and dates only
  n8n->>n8n: Verify the response, log each reminder
  n8n->>Convex: POST /n8n/overdue/ack, signed loan ids
  Convex->>Convex: Idempotent status, reminderSentAt, loanEvent
  Convex-->>n8n: Signed result
```

## Data model

Dates are `YYYY-MM-DD` strings compared in UTC. A loan is overdue when its end date is before today, not on the end date itself.

| Table | Fields | Indexes |
| --- | --- | --- |
| `users` | `clerkId`, `name`, `firstName`, `role` (`admin` or `member`), `trustedLender` | `by_clerkId` |
| `tools` | `ownerId`, `name`, `category`, `condition`, `description`, `status` (`available`, `lent`, `removed`) | `by_owner`, `by_status`, `by_category`, `by_category_and_status` |
| `loans` | `toolId`, `borrowerId`, `ownerId`, `startDate`, `endDate`, `status` (`requested`, `approved`, `declined`, `returned`, `overdue`), `reminderSentAt` | `by_tool`, `by_borrower`, `by_owner`, `by_status`, `by_owner_and_status`, `by_borrower_and_status` |
| `loanEvents` | `loanId`, `type` (`requested`, `approved`, `declined`, `returned`, `reminder_sent`, `overdue`), `actorId`, `at`, `meta`, `idempotencyKey` | `by_loan`, `by_idempotencyKey` |

`lent` means the tool is out today: an overdue loan, or an approved loan that has started and is not marked returned. The status is stored, so a daily Convex cron (`convex/crons.ts`, 00:01 UTC) flips a tool on the first day of a loan approved ahead of time. A future booking does not hide the tool from the available list. The overlap check still rejects a second approved loan on the same days.

Email is not a column. Clerk has it. Convex does not.

## Roles and authorization

I enforce this inside Convex, in the query or mutation that touches the data. The UI hides buttons. That is not the check.

`requireUser` loads the Clerk identity and the `users` row. If there is no identity, the function throws `UNAUTHENTICATED`. If the row does not exist yet, it throws `UNPROVISIONED`. Policies in `convex/lib/authz.ts` then answer the question, and `assertAllowed` throws `FORBIDDEN` when the answer is no.

- A member creates and edits only their own listings, removes only their own, and can request a tool they do not own.
- Only the owner approves, declines, or marks returned. I did not give admins a bypass.
- An admin removes any listing (unless an approved or overdue loan is still open), reads every loan and listing, and sets `trustedLender`.
- The public catalog does not call `requireUser`. Its return value is passed through `toPublicTool`, which keeps `name` and `category` only.

The Next.js routes under `app/(board)` call `auth.protect()` so a signed-out visitor is sent to Clerk. `proxy.ts` runs Clerk's middleware so that `auth()` works. A forged request that skips the proxy still hits Convex, which has no session and rejects the call.

The first admin is not a checkbox in the app. Set `LENDLOOP_ADMIN_CLERK_IDS` to your Clerk user id (Clerk dashboard, Users). The next call to `ensureCurrentUser` promotes that id. Removing the id later does not demote a row that is already admin. I would rather an operator demote someone in the Convex dashboard than have a missing env var quietly take admin away.

`tests/board.test.ts` runs the real functions against `convex-test`: anonymous reads fail, a member cannot borrow their own tool or remove someone else's, an admin cannot approve a loan they do not own, and a replayed overdue ack does not insert a second reminder.

## Local setup

You need Node.js 22 (`nvm use` will read `.nvmrc`), npm, a free Clerk application, a free Convex account, and Docker if you want n8n. The app builds and the tests run with none of those accounts. The steps below are what you need to click through it.

1. Install and copy the env template.

   ```bash
   npm install
   cp .env.example .env.local
   ```

2. Create a Clerk application. Enable email, or whatever sign-in method you want. In the Clerk dashboard open **Integrations → Convex** (or the Convex integration setup) and activate it. That provisions a JWT template whose audience is `convex`. Copy the Frontend API URL. In development it looks like `https://verb-noun-00.clerk.accounts.dev`. Also copy the publishable key and the secret key into `.env.local` as `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY`.

3. Start Convex and point it at Clerk. In one terminal:

   ```bash
   npx convex dev
   ```

   The first run asks you to log in and create a project. It prints `NEXT_PUBLIC_CONVEX_URL`. Put that in `.env.local`. Then set the deployment variables. These are not read from `.env.local` by Convex functions:

   ```bash
   npx convex env set CLERK_JWT_ISSUER_DOMAIN https://verb-noun-00.clerk.accounts.dev
   npx convex env set LENDLOOP_HMAC_SECRET "$(openssl rand -hex 32)"
   npx convex env set LENDLOOP_ADMIN_CLERK_IDS user_your_clerk_id
   ```

   Use the same HMAC secret in `.env.local` as `LENDLOOP_HMAC_SECRET`. Generate `N8N_ENCRYPTION_KEY` the same way and put it in `.env.local` too. `convex/convex.config.ts` requires the issuer and the HMAC secret, so `npx convex dev` will refuse to sync until those two are set.

4. Seed the sample board. The seed is idempotent. Run the reset if you want a clean sample again.

   ```bash
   npm run seed
   # npm run seed:reset
   ```

   The sample lenders are not Clerk users. You can see their tools. You cannot sign in as them. To walk through approve and return, create two Clerk users (a second browser is enough). One lists a tool. The other requests it.

5. Start Next.js, in a second terminal:

   ```bash
   npm run dev
   ```

   Open `http://localhost:3000`. The landing page is public. `/tools`, `/me/*`, `/loans/*`, and `/admin` redirect to Clerk until you sign in.

6. n8n, when you want the automations.

   ```bash
   docker compose up
   ```

   Open `http://localhost:5678`, create the local owner account, then **Workflows → Import from file** for each file in `n8n/workflows/`:

   - `error-handler.json`
   - `loan-requested.json`
   - `overdue-daily.json`

   On the loan-requested and daily-overdue workflows, open the workflow settings and set **Error workflow** to `LendLoop — Error handler`. n8n assigns ids on import, so the JSON cannot point at the error workflow by id ahead of time. Activate all three.

   The Code nodes read `LENDLOOP_HMAC_SECRET` and `CONVEX_SITE_URL` from the container. Compose loads them from `.env.local`. `CONVEX_SITE_URL` is the `*.convex.site` URL from the Convex dashboard, not the `*.convex.cloud` URL.

   Copy the production webhook URL for `lendloop-loan-requested` and set it on Convex:

   ```bash
   npx convex env set N8N_LOAN_REQUESTED_WEBHOOK_URL https://your-n8n-host/webhook/lendloop-loan-requested
   ```

   Convex runs in the cloud even during `npx convex dev`. It cannot reach `http://localhost:5678`. For the request webhook on a laptop, put a tunnel in front of port 5678, or skip this env var. With the var unset, requests still save and the action logs that the webhook was skipped. The overdue workflow is the other direction, so a local n8n can call Convex without a tunnel. You can also fire it by hand from the n8n editor instead of waiting until 08:00 UTC.

   To sign a body the same way the app does:

   ```bash
   LENDLOOP_HMAC_SECRET=your-secret npm run sign -- '{"op":"list-overdue"}'
   ```

   The script prints the two headers and the canonical body. POST that to `https://<deployment>.convex.site/n8n/overdue`.

7. Tests, without any of the accounts above:

   ```bash
   npm run lint
   npm run typecheck
   npm test
   npm run build
   ```

   `npm test` covers the HMAC helper, date overlap, authorization policies, payload minimization, the Convex functions (including a replayed overdue ack), and the exported workflows. `npm run build` needs no live Clerk or Convex project. CI sets placeholder keys that match Clerk's publishable-key format and a fake Convex URL. See `.github/workflows/ci.yml`.

### Environment variables

| Name | Where | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | `.env.local`, Vercel | Clerk's public key for the browser |
| `CLERK_SECRET_KEY` | `.env.local`, Vercel | Clerk's server key. Never in a `NEXT_PUBLIC_` variable |
| `NEXT_PUBLIC_CLERK_SIGN_IN_URL` | `.env.local` | `/sign-in` |
| `NEXT_PUBLIC_CLERK_SIGN_UP_URL` | `.env.local` | `/sign-up` |
| `NEXT_PUBLIC_CONVEX_URL` | `.env.local`, Vercel | Convex client URL, `*.convex.cloud` |
| `CLERK_JWT_ISSUER_DOMAIN` | Convex env | Clerk Frontend API URL. Required |
| `LENDLOOP_HMAC_SECRET` | Convex env and `.env.local` for n8n | Shared HMAC key. Required on Convex |
| `N8N_LOAN_REQUESTED_WEBHOOK_URL` | Convex env | Optional. Unset means "log and skip" |
| `LENDLOOP_ADMIN_CLERK_IDS` | Convex env | Comma-separated Clerk user ids to promote |
| `CONVEX_SITE_URL` | `.env.local` for n8n | Convex HTTP URL, `*.convex.site` |
| `N8N_ENCRYPTION_KEY` | `.env.local` for n8n | n8n encrypts its own credential store with this |

## Security and data minimization

The short version:

- Both directions are HMAC-SHA256 over `timestamp.body`, in `X-LendLoop-Signature` and `X-LendLoop-Timestamp`.
- Stale timestamps (more than five minutes) are rejected, which stops later replays.
- Comparisons do not stop at the first different byte. Convex uses a full-length XOR. n8n uses `crypto.timingSafeEqual`.
- The overdue write-back keys each reminder as `reminder:<loanId>:<day>` and the overdue transition as `overdue:<loanId>`. Running the workflow twice does not insert a second event.
- Secrets stay in Convex env, `.env.local`, and the n8n container. `.env.example` is the only env file in Git.
- The public page returns two fields. Webhooks carry ids, a tool name, dates, and first names. No email, no phone.
- Authorization is in the Convex functions. The layout redirect is extra.

The longer note, including the replay window I did not close, is [docs/SECURITY.md](docs/SECURITY.md).

## Production

I would run Next.js on Vercel, Convex as a production deployment, and n8n on a VM or n8n Cloud, with HTTPS in front of the webhook. Rotate the HMAC secret in Convex and n8n together. There is no dual-key window yet. Watch Convex logs and the n8n error workflow, alert on `lendloop.workflow_failed`, and probe `POST /n8n/overdue` with no signature expecting 401. Back up Convex with `npx convex export` and snapshot the n8n volume. I did not add rate limiting. I would, before anyone but me could hit it.

Details, and the list of what I would do with more time, are in [docs/PRODUCTION.md](docs/PRODUCTION.md).

## Trade-offs and known limitations

- **UTC dates.** "Today" is the UTC calendar day. On a street in the Americas that is wrong for a few hours a night. A neighborhood time zone is the fix, and I did not invent one.
- **One active check, plus overlap.** Available means "not out today". Two non-overlapping future loans can both be approved. I think that is the rule the product asked for. It is also easier to misunderstand than "one loan at a time".
- **The lender marks the return.** The borrower cannot. That matches "the owner confirms it came back". It is a bad fit if the owner is away.
- **Admins cannot approve.** They can remove a listing and read every loan. They cannot decide a request on a tool they do not own. I would rather be narrow here than invent extra power.
- **Sample users cannot sign in.** The seed exists so the public catalog is not blank. Approving a request against a seed listing does nothing useful, because Maya and Priya are rows, not Clerk users.
- **n8n on localhost is invisible to Convex.** Documented above. I would rather say it than ship a webhook URL that only works in a diagram.
- **The notification does not send email.** The default node logs. Adding SMTP is an n8n change. I do not want the owner's address in the webhook in order to make that easy.
- **n8n retries wait a fixed 3 seconds.** The Convex action backs off for real (0.5s, 1.5s, 4.5s). I used n8n's HTTP node retry because that is what the workflow shows. It is not exponential.
- **A replay inside five minutes still verifies.** Idempotency covers the write. The list endpoint would answer again. A nonce table is the proper fix.
- **Lists are unbounded.** `.collect()` is honest for a block and wrong for a city. The overdue fetch stops at 100 and sets `truncated`.
- **No rate limit, no photos, no messages.** Called out in the production note instead of half-built.
- **CI does not sign in.** Lint, types, unit tests, Convex tests with `convex-test`, workflow JSON checks, and `next build` all run without secrets. I have not clicked through Clerk against this repository in an automated browser. The end-to-end path is the setup above.

## How this was built

I built LendLoop with AI-assisted development in Cursor. I decided the data model, where authorization lives, what the webhook is allowed to contain, and which shortcuts were unacceptable (a public list that leaks the owner, a role check that exists only in React, a write-back that double-inserts when n8n retries). I reviewed the functions, the tests, and these notes before calling the project done. The wording in the UI is mine in the sense that I kept the sentences I would actually ship and deleted the ones I would not.

## Project structure

```
app/                         Next.js App Router pages
  (board)/                   Signed-in board, admin, loans
  sign-in, sign-up           Clerk
components/                  UI
convex/
  schema.ts                  Tables and indexes
  auth.config.ts             Clerk JWT issuer
  users.ts tools.ts loans.ts Queries and mutations
  notifications.ts           Signed webhook action
  overdue.ts http.ts         Overdue list and idempotent ack
  seed.ts                    Sample tools
  lib/                       HMAC, dates, authz, payloads
n8n/
  workflows/                 Import these three JSON files
  src/                       The Code node sources the JSON is built from
docs/SECURITY.md
docs/PRODUCTION.md
tests/                       Vitest
proxy.ts                     Clerk middleware for Next.js 16
docker-compose.yml           n8n 1.123.106
```

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Next.js |
| `npm run build` | Production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Vitest |
| `npm run seed` | Insert sample tools, if they are not already there |
| `npm run seed:reset` | Delete the sample rows and insert them again |
| `npm run sign -- '<json>'` | Print HMAC headers for a payload |

The license is MIT. See `LICENSE`.
