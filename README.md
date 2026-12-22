# MedLegal AI Workspace

Turns medicolegal case records into a sourced draft with Claude, then makes a person check every claim against the page it came from before the case can be approved. Built with Next.js, Supabase, and the Anthropic SDK.

**Synthetic data only.** This is a portfolio demo, not a HIPAA-compliant system. Don't enter real patient information.

You can try the review workflow at `/demo` without an account, a database, or an API key.

## What it does

| Screen | Purpose |
|---|---|
| Landing page and `/demo` | A public sample case with hand-written output and no API calls |
| Home | What each person should do next, overdue first |
| Cases | Search, filters, list, and board |
| Overview | Summary, contradictions side by side, findings for and against, missing records |
| Review | Check each claim beside its source: keyboard shortcuts on desktop, swipe cards on phones |
| Timeline | Zoomable chart that marks gaps of more than 30 days in treatment |
| Records | Read, search, and add documents |
| Ask | Questions answered from the case documents, with links to the cited passages |
| Activity | Comments and a full history |
| Report | Printable proof of every claim, its source, and who checked it |
| Insights | How often Claude's claims hold up when people check them |
| AI runs | Every analysis, including failures and retries |

The app can be installed on phones and computers. Case data is never stored offline.

## How bad AI output is handled

1. Claude returns JSON in a fixed schema, with a quote and page number for every item. Zod checks it again on the server.
2. If the JSON is malformed, breaks the schema, or has `confidence_score < 0.75`, the app retries once with the exact error.
3. If the retry also fails, the case moves to `needs_human_review`. A failed run never overwrites an existing summary.
4. The app looks up every quote in the records. Wrong page numbers are corrected, and quotes that don't exist are flagged. A flagged claim can only be verified with a note.
5. Approval is locked until every claim has been checked. Postgres enforces this, not just the interface.

Each run and its result are saved in one transaction, so a case can't change without a log entry.

## Roles

| | Staff | Reviewer |
|---|---|---|
| Read everything, ask questions, comment | Yes | Yes |
| Create cases, add documents, assign, run analysis, send to CRM | Yes | No |
| Check claims, edit and approve summaries, reopen cases | No | Yes |
| Delete anything | No | No |

API routes check these rules. Row-level security, column grants, and triggers in [`supabase/schema.sql`](supabase/schema.sql) enforce the database ones.

## Local setup

You need Node.js 22.12 or later, a [Supabase](https://supabase.com/dashboard) project, and an [Anthropic API key](https://platform.claude.com/settings/keys).

1. Install dependencies and create your environment file:

   ```bash
   npm install
   cp .env.example .env.local
   ```

2. Fill in `.env.local`. The comments in the file say where each value comes from.
3. In the Supabase SQL editor, run all of [`supabase/schema.sql`](supabase/schema.sql). Do this before creating accounts, because it adds the trigger that creates profiles.
4. In Supabase, under **Authentication > Sign In / Providers > Email**, turn off **Confirm email** so demo accounts work right away.
5. Start the app:

   ```bash
   npm run dev
   ```

6. Open <http://localhost:3000/login> and create one Staff and one Reviewer account.

**Upgrading from version 1:** run the new `schema.sql` over your existing database. It turns each case's notes into a document and its AI output into claims, and keeps approvals.

## Deploy to Vercel

1. Push this folder to a Git repository and import it at <https://vercel.com/new>.
2. Add the variables from `.env.example` under **Environment Variables**. `CLAUDE_MODEL` and `ASK_DAILY_LIMIT` are optional.
3. Deploy.
4. In Supabase, under **Authentication > URL Configuration**, set **Site URL** to your Vercel URL.
5. Create your demo accounts, then **turn off new signups** in Supabase under **Authentication > Sign In / Providers**.

Don't skip step 5. Anyone who can sign up can choose the Reviewer role or spend your Claude credits.

The analyze route can run for up to 300 seconds. If your Vercel plan has a lower limit, reduce `maxDuration` and `CLAUDE_BUDGET_MS` in `app/api/cases/[id]/analyze/route.ts`.

## CRM webhook

Approved cases are posted to `N8N_WEBHOOK_URL`. In n8n, use a **Webhook** node with method POST, and use its production URL.

```json
{
  "idempotency_key": "sha256 of the fields below",
  "case_code": "MLC-2026-1A2B3C",
  "claimant_alias": "Claimant Alder",
  "specialty": "Orthopedics",
  "urgency": "medium",
  "contact_email": "claims.alder@example.com",
  "summary": "..."
}
```

Sending the same content again reuses the same key, so the workflow can skip duplicates.

## Demo script

1. On the landing page, verify the second claim. The app shows that its quote was invented.
2. As Staff, create the orthopedic sample case, assign a reviewer, and select **Analyze with Claude**.
3. Open **Overview** for the contradictions and **Timeline** for the treatment gap.
4. As Reviewer, open **Review** on a phone and swipe through the claims. Approval unlocks after the last one.
5. Open **Report** and save it as a PDF.
6. As Staff, select **Send to CRM (n8n)**.
7. Turn on **Demo: Simulate Malformed AI Output** and run the analysis again. Both attempts fail, the approved summary stays, and the case is flagged. This makes no Claude API calls.
8. Open **AI runs** to see the logged errors.

## Checks

```bash
npm run typecheck
```

```bash
npm test
```

```bash
npm run lint
```

The tests run `schema.sql` in an in-memory Postgres, so they check the real access rules and the version 1 upgrade without a Supabase project.
