# Spec: LendLoop

Take-home for Fluence International, Full-Stack Developer. Status: approved 27 December 2026.
Items marked [brief] are required by the posting. Items marked [choice] are our decisions.

## Objective

A neighbourhood tool-lending board. Neighbours list tools, ask to borrow them for a date range, and get notifications and overdue reminders through n8n.

Fluence evaluates: code structure, security-minded thinking, UX and practicality, integration reliability (n8n), and documentation.

## Tech stack

- Next.js (App Router), TypeScript in strict mode [brief]
- Clerk for sign-in [brief]
- Convex for data and backend logic [brief]
- n8n, self-hosted with Docker Compose [brief allows Docker or Cloud]
- Mailpit in the same Compose file, as a local inbox that catches emails [choice]
- Vitest and convex-test for backend tests [choice]

## Features

Public page [brief]
- Name, tagline, and a "Sign in to lend or borrow" button wired to Clerk.
- Read-only list of available tools. The public query returns name and category only. Owner details never leave the server.

Signed in [brief]
- Create a listing: name, category, condition, short description. Edit and delete own listings.
- Browse all tools with availability, filtered by category.
- Request a tool for a date range.
- Approve or decline requests on own tools. Mark a loan as returned.
- Views: My listings, My requests, Incoming requests.

Admin [brief]
- Remove any listing, view all loans, mark a lender as Trusted Lender.

## Data model [choice]

- users: Clerk identity, display name, email, role (user or admin), trustedLender
- listings: owner, name, category, condition, description, removed flag
- loans: listing, borrower, lender, start date, end date, status
- deliveries: one row per webhook or reminder, with a unique key, status, attempts and last error

Loan status: pending -> approved, declined or cancelled; approved -> returned.
Overdue is calculated from the end date, never stored, so it cannot go stale.

## Rules enforced in Convex functions [brief: not only in the UI]

- Identity comes from the verified Clerk token. No function accepts a user ID or role from the client as proof of who is calling.
- Role lives in the Convex users table. No public function can change it; the first admin is set by an internal function run from the command line.
- Only the owner edits a listing. Owner or admin removes it.
- Only the lender approves, declines or marks returned. Only the borrower cancels a pending request.
- Nobody can borrow their own tool.
- Approved date ranges for the same tool cannot overlap. Checked again at approval, inside the same transaction.
- A listing with an active loan cannot be deleted.
- Inputs are validated on the server: lengths, allowed categories, valid date order.

## Automation

1. Request notification [brief]
   - Created or changed request -> deliveries row in the same transaction -> Convex action calls the n8n webhook.
   - n8n verifies the signature, rejects old timestamps, and sends an email to Mailpit.
   - Payload holds only: event ID, event type, recipient email, recipient first name, tool name, dates.
2. Overdue reminders [brief]
   - Daily schedule in n8n -> signed request to a Convex HTTP endpoint -> email per borrower -> signed write-back.
   - The key is loan ID plus date, so a retry cannot create a second reminder record.
3. Error workflow [brief]
   - Failed runs are logged and sent to the Mailpit inbox. Convex also retries with increasing delays and records the final failure.

Security in both directions [brief]
- HMAC-SHA256 over timestamp plus raw body, with a separate secret for each direction.
- Constant-time comparison and a 5-minute limit on timestamps.
- Secrets live in environment variables and n8n credentials. Never in code or exported workflow JSON.

Known limit to document: an email can still be sent twice if n8n crashes after sending and before the write-back. Records stay unique; exactly-once email is not possible over SMTP.

Bonus [brief]: show recent activity on each loan, such as "Reminder sent 2 days ago". Included, built last.

## Commands

- App: npm run dev
- Backend: npx convex dev
- n8n and Mailpit: docker compose up -d
- Tests: npm test
- Checks: npm run lint, npm run typecheck, npm run build

## Project structure

- app/          pages and layouts
- components/   UI components
- convex/       schema, functions, HTTP endpoints, permission helpers
- lib/          shared code with no secrets
- n8n/          exported workflow JSON
- tests/        backend and signature tests
- docs/         architecture and security notes
- docker-compose.yml, .env.example, README.md

## Code style

Permission checks sit at the top of each function, using one shared helper:

    export const approve = mutation({
      args: { loanId: v.id("loans") },
      handler: async (ctx, { loanId }) => {
        const user = await requireUser(ctx);
        const loan = await requireLoanLender(ctx, loanId, user._id);
        // state change follows
      },
    });

Small functions, plain names, comments only where the reason is not obvious.

## Testing

- Each permission rule has a test that the wrong user is refused.
- Date overlap, including same-day edges and two competing approvals.
- Signature: valid, wrong secret, changed body, expired timestamp.
- Reminder write-back sent twice creates one record.
- Manual run of the full flow with two users and one admin, on desktop and phone widths.

## Boundaries

- Always: run tests before each commit.
- Ask first: new dependencies, schema changes after approval, anything published online.
- Never: commit secrets, or reuse code or accounts from an employer.

## Out of scope

Payments, chat, maps, photo uploads, real email delivery. No healthcare content.

## Deliverables

- GitHub repository
- Exported n8n workflow JSON
- README: setup, environment variables, architecture, security and data-minimisation decisions
- Short note on what would change for production

## Success criteria

- Every [brief] item works in a clean clone by following the README.
- Tests, lint, type check and build pass.
- A signed-out visitor cannot read owner details, including by calling Convex directly.
- With n8n stopped, a request still saves, and the failed delivery is visible and retried.
