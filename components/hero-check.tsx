"use client";

import Link from "next/link";
import { useState } from "react";
import { DEMO_CLAIMS, DEMO_DOCUMENTS } from "@/lib/demo-case";
import type { Claim } from "@/lib/types";
import { Icon } from "./icons";
import { ClaimCard } from "./review-workspace";

const byText = (text: string): Claim => DEMO_CLAIMS.find((claim) => claim.text.includes(text))!;

const ROUNDS: { claim: Claim; supported: boolean; explain: string }[] = [
  {
    claim: byText("MRI showed"),
    supported: true,
    explain: "The MRI report says exactly this, so the claim holds up.",
  },
  {
    claim: byText("maximum medical improvement"),
    supported: false,
    explain: 'That quote was invented. The evaluation says the opposite: "Not at maximum medical improvement." The app flagged it before you saw it.',
  },
  {
    claim: byText("earlier right shoulder injury"),
    supported: true,
    explain: "Both quotes are real, and they can't both be right. That is a contradiction worth raising.",
  },
];

/** The landing page's hero: check three claims the way a reviewer does. */
export function HeroCheck() {
  const [round, setRound] = useState(0);
  const [answer, setAnswer] = useState<boolean | null>(null);
  const [score, setScore] = useState(0);
  const current = ROUNDS[round];

  if (!current) {
    return (
      <div className="card p-6" role="status">
        <p className="text-xl font-bold">
          You got {score} of {ROUNDS.length} right.
        </p>
        <p className="mt-2 text-muted">
          The sample case has {DEMO_CLAIMS.length} claims. Approval stays locked until every one has been checked.
        </p>
        <Link href="/demo" className="btn btn-link-primary mt-5">
          Review the whole case
        </Link>
      </div>
    );
  }

  const decide = (verified: boolean) => {
    setAnswer(verified);
    if (verified === current.supported) setScore(score + 1);
  };

  return (
    <div className="card overflow-hidden">
      <div className="flex items-baseline justify-between border-b border-line px-5 py-3 text-sm">
        <h2 className="font-bold">Is this claim supported?</h2>
        <span className="text-muted tabular-nums">
          {round + 1} of {ROUNDS.length}
        </span>
      </div>
      <ClaimCard claim={current.claim} documents={DEMO_DOCUMENTS} />
      <div className="border-t border-line p-4" aria-live="polite">
        {answer === null ? (
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => decide(false)} className="btn btn-secondary min-h-11 gap-1.5">
              <Icon name="cross" className="size-4" />
              Reject
            </button>
            <button type="button" onClick={() => decide(true)} className="btn btn-primary min-h-11 gap-1.5">
              <Icon name="check" className="size-4" />
              Verify
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-sm">
              <strong>{answer === current.supported ? "Right." : "Not quite."}</strong> {current.explain}
            </p>
            <button
              type="button"
              autoFocus
              onClick={() => {
                setRound(round + 1);
                setAnswer(null);
              }}
              className="btn btn-primary"
            >
              {round === ROUNDS.length - 1 ? "See your score" : "Next claim"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
