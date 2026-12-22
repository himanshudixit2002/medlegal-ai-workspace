import Link from "next/link";
import { HeroCheck } from "@/components/hero-check";
import { LandingTimeline } from "@/components/landing-timeline";
import { PublicHeader } from "@/components/public-header";

const STEPS = [
  {
    title: "Claude drafts",
    text: "It reads every document in the case and returns a timeline, findings, contradictions, missing records, and a summary. Each item comes with a quote and a page number.",
  },
  {
    title: "The app checks the quotes",
    text: "It searches the records for every quote, word for word. Wrong page numbers are corrected, and quotes that don't exist are flagged.",
  },
  {
    title: "A reviewer signs off",
    text: "They verify, correct, or reject each claim beside its source. The database refuses to approve a case while any claim is unchecked.",
  },
];

const CAPABILITIES = [
  { title: "Messy records", text: "Reads PDFs, scans, and handwriting. Flags duplicate pages and pages that belong to someone else." },
  { title: "Medical picture", text: "Diagnoses on a body map, medications, work restrictions over time, and every provider involved." },
  { title: "Bills", text: "A ledger by provider with exact totals. Charges billed twice are caught and left out." },
  { title: "Drafts", text: "Memos, examiner letters, and outlines written only from claims a person accepted, with every citation checked." },
  { title: "Follow-up", text: "Requests for missing records, suggested tasks, deadlines, and a calendar for the whole team." },
  { title: "Sharing", text: "Word and CSV exports, numbered record packets, and report links that expire and log each visit." },
];

const FAILURES = [
  {
    title: "The output is malformed or unsure",
    text: "The app retries once, telling Claude exactly what was wrong. If that fails too, the case goes to a person.",
  },
  {
    title: "A quote was invented",
    text: "It's flagged before review. A reviewer can only verify it by writing down how they confirmed it.",
  },
  {
    title: "A new run fails on an approved case",
    text: "The approved summary stays as it was. The failure is logged with the full response.",
  },
];

export default function LandingPage() {
  return (
    <>
      <PublicHeader />
      <main>
        <section className="mx-auto grid max-w-6xl items-start gap-10 px-4 py-12 sm:px-6 lg:min-h-[46rem] lg:grid-cols-[1.05fr_1fr] lg:gap-16 lg:py-20">
          <div className="lg:pt-16">
            <h1 className="text-4xl leading-[1.1] font-bold tracking-tight text-balance sm:text-5xl">
              Every AI claim, checked against the record
            </h1>
            <p className="mt-5 max-w-[52ch] text-lg leading-relaxed text-muted">
              MedLegal AI Workspace turns medicolegal case files into a sourced draft. Nothing is approved until a person has checked each
              claim against the page it came from.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-3">
              <Link href="/demo" className="btn btn-link-primary min-h-11 px-5">
                Try the sample case
              </Link>
              <span className="text-sm text-muted">No account needed</span>
            </div>
          </div>
          <HeroCheck />
        </section>

        <section className="border-y border-line bg-surface">
          <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
            <h2 className="text-2xl font-bold">How a case gets approved</h2>
            <ol className="mt-8 grid gap-8 md:grid-cols-3">
              {STEPS.map((step, i) => (
                <li key={step.title}>
                  <span className="inline-flex size-8 items-center justify-center rounded bg-marker font-bold text-ink-fixed" aria-hidden>
                    {i + 1}
                  </span>
                  <h3 className="mt-3 text-lg font-bold">{step.title}</h3>
                  <p className="mt-1.5 leading-relaxed text-muted">{step.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <h2 className="text-2xl font-bold">Gaps in care stand out</h2>
          <p className="mt-2 mb-8 max-w-prose text-muted">
            This is the sample case&apos;s timeline. Select any event to read the passage behind it.
          </p>
          <LandingTimeline />
        </section>

        <section className="border-t border-line">
          <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
            <h2 className="text-2xl font-bold">From a box of records to a signed report</h2>
            <dl className="mt-8 grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
              {CAPABILITIES.map((item) => (
                <div key={item.title}>
                  <dt className="font-bold">{item.title}</dt>
                  <dd className="mt-1.5 leading-relaxed text-muted">{item.text}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section className="border-t border-line bg-surface">
          <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-6 lg:grid-cols-[1fr_1.6fr]">
            <div>
              <h2 className="text-2xl font-bold text-balance">What happens when the AI gets it wrong</h2>
              <p className="mt-3 text-muted">AI drafts fail sometimes. The workspace is built to show it.</p>
            </div>
            <dl className="divide-y divide-line">
              {FAILURES.map((failure) => (
                <div key={failure.title} className="py-5 first:pt-0">
                  <dt className="font-bold">{failure.title}</dt>
                  <dd className="mt-1 max-w-prose leading-relaxed text-muted">{failure.text}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>
      </main>
      <footer className="border-t border-line">
        <div className="mx-auto max-w-6xl px-4 py-8 text-sm text-muted sm:px-6">
          <p className="max-w-prose">
            A portfolio project. Every person, provider, and record here is fictional, and the sample output was written by hand. It is not
            certified for real patient data.
          </p>
        </div>
      </footer>
    </>
  );
}
