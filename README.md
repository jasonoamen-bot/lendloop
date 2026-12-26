# LendLoop

**Borrow what you need. Lend what you don't.**

A neighbourhood tool-lending board. Neighbours list tools, ask to borrow them for a range of dates, and get notified and reminded by automated workflows.

![The LendLoop home page: a hammer leaves its outline on a tool board and travels to a neighbour's house](docs/home.png)

Built with Next.js (App Router), Clerk, Convex, n8n and TypeScript.

- [Run it locally](#run-it-locally)
- [How it works](#how-it-works)
- [Roles and rules](#roles-and-rules)
- [The n8n integration](#the-n8n-integration)
- [Security and data minimisation](#security-and-data-minimisation)
- [Design](#design)
- [What I would change for production](#what-i-would-change-for-production)

## Run it locally

You need Node.js 22 or newer, Docker, and a free Clerk account. Convex runs on your machine and needs no account.

**1. Install**

```bash
npm install
cp .env.example .env.local
```

**2. Set up Clerk**

Create an application in the [Clerk dashboard](https://dashboard.clerk.com). Put its publishable and secret keys in `.env.local`, and keep the *Frontend API URL* for step 4.

Then create a JWT template named exactly `convex`, with these claims. It tells Convex who is signed in.

```json
{
  "aud": "convex",
  "name": "{{user.full_name}}",
  "email": "{{user.primary_email_address}}"
}
```

**3. Create the local Convex backend**

```bash
npx convex dev --once
```

The first run creates the backend, then stops because its environment variables are missing. That is expected.

**4. Generate the secrets**

```bash
npm run setup -- https://your-app.clerk.accounts.dev
```

This creates `n8n/.env` with random secrets and gives Convex its copy.

**5. Start everything**, each in its own terminal

```bash
npm run dev:backend
```
```bash
docker compose up
```
```bash
npm run dev
```

| What | Where |
| --- | --- |
| LendLoop | http://localhost:3000 |
| n8n | http://localhost:5678 |
| Inbox that catches every email | http://localhost:8025 |

The credentials and all five workflows are loaded into n8n for you. The first start takes two or three minutes, later ones less. Messages created before n8n is ready are sent once it is. n8n asks you to create a local owner account the first time you open it.

**6. Make yourself an admin**, after signing in once

```bash
npm run make-admin -- you@example.com
```

**7. Add demo data**, including a loan that is already overdue, so there is something to remind you about

```bash
npm run demo-data -- you@example.com
```

**Tests:** `npm test`. They need no accounts and no running services.

**Send overdue reminders now** instead of waiting for 09:00 UTC:

```bash
npm run remind
```

Run it twice, and the second run sends nothing.

**See a failure recover:** run `docker compose stop mailpit` and request a tool. The failed message appears on the loan and the admin page. Run `docker compose start mailpit` and it goes out on the next retry.

**If sign-in loops back to the sign-in page,** check your computer's clock. Clerk rejects tokens when it is more than a few seconds off.

**If port 3000 is taken,** run `npm run dev -- -p 3100` and change `APP_URL` in `n8n/.env` to match.

**If port 3210 is taken,** Convex picks another. Copy the port of `NEXT_PUBLIC_CONVEX_SITE_URL` from `.env.local` to `CONVEX_SITE_URL` in `n8n/.env`.

### Environment variables

| Variable | Lives in | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_CONVEX_URL` | `.env.local` | Convex address for the browser |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` | `.env.local` | Clerk |
| `CLERK_JWT_ISSUER_DOMAIN` | Convex | Whose sign-in tokens to trust |
| `N8N_WEBHOOK_URL` | Convex | Where to announce a new message |
| `CONVEX_TO_N8N_SECRET` | Convex and `n8n/.env` | Convex signs, n8n verifies |
| `N8N_TO_CONVEX_SECRET` | Convex and `n8n/.env` | n8n signs, Convex verifies |
| `N8N_ENCRYPTION_KEY` | `n8n/.env` | Encrypts the credentials n8n stores |
| `CONVEX_SITE_URL`, `APP_URL`, `OPERATOR_EMAIL`, `SMTP_*` | `n8n/.env` | Addresses and mail server |

## How it works

```mermaid
sequenceDiagram
    participant U as Browser
    participant C as Convex
    participant N as n8n
    participant P as Recipient
    U->>C: Approve request (Clerk token)
    Note over C: Check owner, dates and overlaps.<br/>Save the loan and a queued message<br/>in one transaction.
    C->>N: Signed webhook: { deliveryId }
    N-->>C: 202 Accepted
    N->>C: Signed claim: { deliveryId, runId }
    C-->>N: Recipient, tool and dates (once only)
    N->>P: Email
    N->>C: Signed report: sent or failed
    C-->>U: "Approval notice sent just now"
```

The overdue workflow is the same from the claim onwards. It starts from a daily schedule and claims every overdue loan that has not been reminded that day.

```
app/                 Pages. (member) needs sign-in, page.tsx is public
components/, lib/    Shared UI and formatting
convex/
  schema.ts          Tables and indexes
  users.ts           Profiles and roles
  seed.ts            Demo data
  tools.ts           Listings and availability
  loans.ts           Requests and their rules
  deliveries.ts      The outbox: queue, claim, report, retry
  http.ts            The four signed endpoints n8n may call
  lib/               Auth checks, dates, request signing
n8n/workflows/       Exported workflows
scripts/             Setup, first admin, demo data
tests/               Permissions, loan rules, automation
```

## Roles and rules

Every rule is enforced inside Convex functions. The UI hides buttons people cannot use, but nothing depends on that.

| | Signed out | User | Admin |
| --- | --- | --- | --- |
| See available tools | Name and category only | Yes | Yes |
| List tools, request to borrow | | Yes | Yes |
| Edit a listing | | Own | Own |
| Remove a listing | | Own | Any |
| Approve, decline, mark returned | | Own tools | Own tools |
| Cancel a request | | Own requests | Own requests |
| See loans | | Own side | All |
| Mark a Trusted Lender, see automation problems | | | Yes |

The brief left some cases open. I chose:

- **Only the owner marks a loan as returned.** They are the one who can check that the tool is back.
- **An overdue tool stays unavailable** until it is marked returned, whatever its end date says.
- **Two overlapping requests may both wait, but only one can be approved.** The check runs again at approval, and Convex transactions are serialisable, so two approvals at once cannot both pass.
- **Removing a listing keeps its history.** Waiting requests are declined and those borrowers are told. An owner has to finish a promised or running loan first. An admin does not.
- **Dates are whole days in UTC,** so "overdue" means the same for the app and the workflow.
- **The first admin is created from the command line.** No function reachable from a browser can grant the role.

## The n8n integration

| Workflow | Starts from | Does |
| --- | --- | --- |
| Loan notifications | Convex webhook | Verifies the signature, claims the message, sends it |
| Overdue reminders | Daily, 09:00 UTC | Claims overdue loans, sends reminders |
| Send and report | The two above | Writes the email, sends it, reports the result |
| Signed Convex request | All the others | Signs and retries every call to Convex |
| Error handler | A failed run | Emails the operator, records it for the admin page |

### No duplicates

Every message is one row with a unique key, such as `approved:<loan>` or `overdue:<loan>:<date>`. n8n has to claim the row before it sends. Convex hands it to one run at a time and never hands out a row that was already sent.

| If this happens | Then |
| --- | --- |
| The webhook arrives twice | The second run gets nothing to send |
| The daily workflow runs twice | Loans already reminded today are skipped |
| An answer from Convex gets lost | The same run may ask again and gets the same work |
| The "sent" report arrives twice | The second is answered `duplicate` and changes nothing |

One gap remains, and I would rather name it than hide it. If n8n sends an email and dies before it reports back, the message goes out again. A mail server and a database cannot be updated in one step, so the choice is between a rare duplicate and a rare loss. For a reminder, the duplicate is the smaller problem.

### No silent failures

| If this breaks | It recovers by | You see it |
| --- | --- | --- |
| n8n is down | Convex calls again after 30 s, 2 min, 10 min and 1 h | On the loan, then on the admin page with a *Try again* button |
| A notification run dies halfway | Its claim expires after 90 s and the next call picks it up | Same |
| The daily run dies halfway | Reminders without a report are marked as failed after 10 min. The next run sends them | The loan and the admin page |
| The mail server refuses | Three tries in n8n, then the retries above | The loan, the admin page and the operator's inbox |
| Convex is down | n8n tries each call three times | The operator's inbox and the failed run in n8n |

One bad address does not stop the other reminders in the same run.

## Security and data minimisation

**Requests are signed in both directions** with HMAC-SHA256 over the timestamp, the endpoint and the exact body.

- The timestamp limits a captured request to five minutes.
- The endpoint is part of the signature, so a signed claim cannot be replayed as a report.
- Each direction has its own secret, so a leaked one cannot be used the other way.
- Signatures are checked before the body is parsed, and compared without leaking timing.

**Secrets stay out of the repository.** n8n keeps them in encrypted credentials. The exported workflows contain credential names only, and workflows cannot read environment variables.

**Personal data goes only where it is needed.**

- The webhook carries an id. A stolen or logged webhook says nothing about anyone.
- A claim returns seven fields: message id, kind, email, first name, tool name and two dates. It does not say who the other person is.
- n8n has no endpoint that lists users or loans.
- No page receives an email address, not even the admin page. A test checks this.
- The public page gets names and categories. Owners and ids are not sent, rather than hidden.
- n8n keeps no data from successful runs, and deletes failed ones after three days. Email addresses are removed from error messages before they are stored.
- Acting on someone else's loan gives the same answer as asking about one that does not exist.

## Design

Workshops often paint the outline of each tool on the wall, so an empty spot shows what is missing. LendLoop borrows that. A tool that is available hangs on the board as a solid shape, and a tool that is on loan leaves its outline.

Movement is used where it says something:

- On the home page a tool leaves its outline, visits a neighbour and comes back.
- On each loan, a ring fills up while the tool is out and closes when it is returned.
- Lists, tabs and dialogs move just enough to show what changed.

People who ask their device for less motion get a still page. Everyone else can pause the home page animation. Colour is never the only sign: every state is also written out.

## What I would change for production

- **Email:** a real provider that accepts an idempotency key. Passing it the message id would close the duplicate gap above.
- **Hosting:** Convex Cloud with separate preview and production deployments, and n8n on Postgres behind HTTPS with its editor off the public internet.
- **Secrets:** a secret manager, and support for two valid signing secrets at a time so they can be rotated without downtime.
- **Monitoring:** an alert when messages wait too long, and a check that the daily run really happened. A schedule that never fires does not produce an error.
- **Abuse:** rate limits on new requests and listings, and a way to report a listing.
- **Privacy:** let people delete their account and data, following Clerk's `user.deleted` event, and set how long finished loans are kept.
- **Audit:** a log of admin actions. Today a removed listing does not say who removed it.
- **Scale:** pagination. Lists currently stop at 50 to 200 rows.
- **Dates:** a time zone per neighbourhood in place of UTC.
- **Delivery:** CI that runs the type check and tests, and browser tests for the main journeys.
