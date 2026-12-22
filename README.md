# MedLegal AI Workspace

An internal portal where staff turn synthetic medicolegal case notes into structured drafts with Claude, and reviewers check, edit, and approve them. Built with Next.js, Supabase, and the Anthropic SDK.

**Synthetic data only.** This is a portfolio demo, not a HIPAA-compliant system. Don't enter real patient information.

## How bad AI output is handled

1. Claude is asked for JSON matching a fixed schema, and Zod checks the response again on the server.
2. If the JSON is malformed, breaks the schema, or has `confidence_score < 0.75`, the app retries once with the exact error.
3. If the retry also fails, the case moves to `needs_human_review`. Existing summaries are never overwritten by a failed run.
4. Every run is logged in `ai_runs` before the case changes, including both raw responses.

A Claude API error is logged as `api_error`. If Claude was never reached, the case status doesn't change.

## Roles

| | Staff | Reviewer |
|---|---|---|
| View cases and AI runs | Yes | Yes |
| Create cases, run analysis, send to CRM | Yes | No |
| Edit and approve summaries | No | Yes |
| Delete cases | No | No |

API routes check these rules, and Postgres enforces the database ones with row-level security and column grants. Only the server can write AI results and `ai_runs`.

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

6. Open <http://localhost:3000> and create one Staff and one Reviewer account.

## Deploy to Vercel

1. Push this folder to a Git repository and import it at <https://vercel.com/new>.
2. Add every variable from `.env.example` under **Environment Variables**. `CLAUDE_MODEL` is optional.
3. Deploy.
4. In Supabase, under **Authentication > URL Configuration**, set **Site URL** to your Vercel URL.
5. Create your demo accounts, then **turn off new signups** in Supabase under **Authentication > Sign In / Providers**.

Don't skip step 5. Anyone who can sign up can choose the Reviewer role or, as Staff, spend your Claude credits.

The analyze route can run for up to 300 seconds. If your Vercel plan has a lower limit, reduce `maxDuration` in `app/api/cases/[id]/analyze/route.ts` and the timeout in `lib/ai/analyze.ts`.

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

1. As Staff, create a case from a sample record and select **Analyze with Claude**.
2. Click a source quote in the timeline to highlight it in the notes.
3. As Reviewer, edit the summary and select **Approve Summary**.
4. As Staff, select **Send to CRM (n8n)**.
5. Turn on **Demo: Simulate Malformed AI Output** and run the analysis again. Both attempts fail, the approved summary stays, and the case is flagged for review. This makes no Claude API calls.
6. Open **AI runs** to see the logged errors.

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
