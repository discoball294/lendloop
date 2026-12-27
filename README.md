# LendLoop

Borrow what you need. Lend what you don't. A neighbourhood tool-lending board built with Next.js, Clerk, Convex and n8n.

Built with AI assistance. `SPEC.md` has the requirements, `DESIGN.md` the interface decisions.

## Setup

You need Node.js 22 or newer, Docker, and free Clerk and Convex accounts.

1. `npm install`
2. In Clerk, create an application that asks for a first name at sign-up, and turn on its Convex integration. Copy `.env.example` to `.env.local` and add both Clerk keys. Then open Sessions, Customize session token, and set the claims to:

       {
         "aud": "convex",
         "email": "{{user.primary_email_address}}",
         "given_name": "{{user.first_name}}"
       }

   Convex rejects tokens without `aud`. LendLoop needs the email for notifications.
3. Run `npx convex dev`. It adds the Convex settings to `.env.local`, then asks for `CLERK_JWT_ISSUER_DOMAIN`. Set it to your Clerk Frontend API URL, then run `npx convex dev` again and leave it running:

       npx convex env set CLERK_JWT_ISSUER_DOMAIN https://your-app.clerk.accounts.dev

4. In a second terminal, run `npm run setup:n8n`, then `docker compose up -d`.
5. `npm run dev`, then open http://localhost:3000.

Emails arrive in the local inbox at http://localhost:8025. n8n is at http://localhost:5678.

Optional: `npx convex run seed:demo` adds sample tools. To make a signed-in user an admin:

    npx convex run users:makeAdmin '{"email":"you@example.com"}'

**Convex must be able to reach n8n.** A cloud deployment cannot call `localhost`. Either run Convex locally, or expose port 5678 through a tunnel and set `N8N_WEBHOOK_URL` in your shell before step 4.

**Docker inside WSL without Docker Desktop:** pass the Windows host address, for example `npm run setup:n8n -- http://172.18.80.1:3211`.

## Environment variables

| Name | Where | Purpose |
|---|---|---|
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` | `.env.local` | Sign-in |
| `CONVEX_DEPLOYMENT`, `NEXT_PUBLIC_CONVEX_URL`, `NEXT_PUBLIC_CONVEX_SITE_URL` | `.env.local`, written by Convex | Which backend to use |
| `CLERK_JWT_ISSUER_DOMAIN` | Convex | Whose tokens to trust |
| `N8N_WEBHOOK_URL` | Convex | Where events are sent |
| `CONVEX_TO_N8N_SECRET`, `N8N_TO_CONVEX_SECRET` | Convex and `.env.n8n`, written by `setup:n8n` | Signing, one secret per direction |
| `CONVEX_SITE_URL` | `.env.n8n` | Convex address as seen from Docker |

## Architecture

    Browser -> Next.js -> Convex -> signed webhook -> n8n -> email
                            ^                          |
                            +---- signed requests -----+

- `convex/lib/access.ts`: who is calling and what they may touch
- `convex/listings.ts`, `convex/loans.ts`: tools, requests, approvals and returns
- `convex/deliveries.ts`: notifications, retries and reminders
- `convex/http.ts`: the two endpoints n8n calls
- `n8n/workflows/`: request notifications, overdue reminders, failed runs

**Request notification.** The loan change and its delivery record are saved in one transaction. An action then calls n8n, which checks the signature and sends the email. If n8n does not accept it, Convex tries again after 30 seconds, 1, 2 and 4 minutes, then marks the delivery as failed.

**Overdue reminders.** Every day at 09:00 UTC, n8n asks Convex for late loans, emails each borrower and reports the result. There is one record per loan per day, so a repeated report cannot create a duplicate. A loan that is still late is included again in the next run.

**Failures.** A failed n8n run triggers the "failed runs" workflow, which emails the operator. If the email server itself is down, that alert cannot be sent either; the failed run stays visible in n8n.

## Security

- Every permission is checked in a Convex function. The interface only decides what to show.
- The caller comes from the verified Clerk token. No function accepts a role, or a user ID as proof of who is calling.
- The first admin can only be set from the Convex command line or dashboard.
- Someone else's loan and a missing loan give the same answer.
- Requests between Convex and n8n carry an HMAC-SHA256 signature over the timestamp and raw body. Anything older than five minutes is refused. A captured request could be replayed within that window.
- Secrets live in environment variables and encrypted n8n credentials, never in code or workflow files.

## Data minimisation

- The public query returns tool name and category. No IDs, no owner.
- Members see each other's first name (or display name if Clerk has no first name), never an email address.
- Webhooks carry only what the email needs, and do not name the other person.
- n8n does not keep successful runs. Failed runs, which can include a name and email, are pruned after seven days.

## Known limits

- An email can arrive twice if n8n stops after sending and before reporting back. The records stay correct.
- Dates are compared in UTC, so "today" can be off by some hours for a neighbour.
- Lists are capped at 100 to 200 rows, without paging.

## Checks

    npm test
    npm run lint
    npm run typecheck
    npm run build

## Before running this in production

- Production Clerk and Convex deployments, with a separate n8n behind HTTPS and its editor closed to the public
- A real email provider, with bounce handling
- Alerts for failed deliveries through a channel that does not depend on email
- Remember processed event IDs in n8n, to stop replays and reduce duplicate emails
- Rate limits on listing and requesting, and an audit log for admin actions
- Account deletion and a retention period for old loans
- Paging, and each neighbourhood's own time zone
