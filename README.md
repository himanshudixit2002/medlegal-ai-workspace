# MedLegal AI Workspace

Turns medicolegal case records into a sourced draft with Claude, then makes a person check every claim against the page it came from before the case can be approved. Built with Next.js, Supabase, and the Anthropic SDK.

**Synthetic data only.** This is a portfolio demo, not a HIPAA-compliant system. Don't enter real patient information.

You can try the review workflow at `/demo` without an account, a database, or an API key.

## What it does

**Records**
- Upload PDFs, text, scans, and photos. Claude transcribes scans and handwriting on request
- Type, date, and provider are filled in automatically
- Duplicate pages and pages that name someone else are flagged, and can be left out of the analysis
- Search one case, or every record in the workspace with Cmd+K or Ctrl+K
- Print a numbered packet of chosen documents

**Analysis**
- Timeline with treatment gaps of more than 30 days, filtered by provider or by before and after the incident
- Contradictions side by side, findings for and against, and missing records
- Diagnoses on a body map, medications, work capacity, and providers
- Billing ledger with exact totals and possible double charges
- Playbooks that tell Claude what to focus on for each kind of case
- Questions answered from the case documents, with links to the cited passages

**Review**
- Check each claim beside its source: keyboard shortcuts on desktop, swipe cards on phones
- Add facts Claude missed by selecting text on a page
- Compare the summary with Claude's version word by word
- A checklist of what is left before the case is finished

**Output**
- Printable proof report of every claim, its source, and who checked it
- Word and CSV exports
- Memos, examiner letters, deposition outlines, and demand letters, written only from accepted claims with every citation checked
- Share links that expire, can be turned off, and record each visit

**Team**
- Home page and board, tasks with suggestions, deadlines, and a calendar
- Letters and tracking for missing records
- Comments with mentions, notifications, and a full history
- Insights on how often Claude is right, and what it costs

It works on phones and computers, in light and dark mode, and can be installed as an app. Case data is never stored offline.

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
| Read everything, ask questions, comment, write drafts, manage tasks, share approved reports | Yes | Yes |
| Create cases, manage documents, assign, run analysis, request records, edit playbooks, send to CRM | Yes | No |
| Check and add claims, edit and approve summaries, reopen cases | No | Yes |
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

**Upgrading:** run the new `schema.sql` over your existing database. It upgrades versions 1 and 2 in place and keeps cases, claims, and approvals.

## Deploy to Vercel

1. Push this folder to a Git repository and import it at <https://vercel.com/new>.
2. Add the variables from `.env.example` under **Environment Variables**. The comments say which are optional.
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

Set `N8N_WEBHOOK_SECRET` to sign each request. The `X-MedLegal-Signature` header is then `sha256=` followed by the HMAC-SHA256 of the raw body, in hex. Check it in n8n before trusting a request.

## What Claude costs

Analysis, questions, drafts, and scans call Claude. Each has a daily limit per person, set in `.env.local`, and **Insights** shows tokens and an estimated cost. Everything else, including duplicate checks, gaps, bill totals, and task suggestions, is plain code and free.

## Demo script

1. On the landing page, verify the second claim. The app shows that its quote was invented.
2. As Staff, create the orthopedic sample case with the workers' compensation playbook, and assign a reviewer.
3. Open **Records**. Leave out the duplicate fax and the page that belongs to someone else.
4. Select **Analyze with Claude**. Then show **Timeline** for the treatment gap, **Medical** for the body map, and **Bills** for the MRI charged twice.
5. As Reviewer, open **Review** on a phone and swipe through the claims. Approval unlocks after the last one.
6. In **Drafts**, write a case memo and click a citation to see its source.
7. Open **Report**, download the Word document, and create a share link.
8. As Staff, accept a suggested task in **Follow-up** and select **Send to CRM (n8n)**.
9. Turn on **Demo: Simulate Malformed AI Output** and run the analysis again. Both attempts fail, the approved summary stays, and the case is flagged. This makes no Claude API calls.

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

The tests run `schema.sql` in an in-memory Postgres, so they check the real access rules and upgrades without a Supabase project. Every pull request runs all three checks and a build.
