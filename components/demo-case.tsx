"use client";

import Link from "next/link";
import { useState } from "react";
import { DEMO_CLAIMS, DEMO_DOCUMENTS, DEMO_INCIDENT_DATE, DEMO_QUESTIONS, DEMO_SUMMARY } from "@/lib/demo-case";
import { checkLocally } from "@/lib/local-check";
import type { Claim } from "@/lib/types";
import { Answer } from "./ask-panel";
import { BillsView } from "./bills-view";
import { CaseBrief } from "./case-brief";
import { SummaryWarning } from "./case-review";
import { MedicalView } from "./medical-view";
import { Notice } from "./notice";
import { ReviewWorkspace } from "./review-workspace";
import { SourceProvider } from "./source";
import { TimelineView } from "./timeline-view";

const TABS = ["Review", "Overview", "Timeline", "Medical", "Bills", "Ask"] as const;
type Tab = (typeof TABS)[number];

/** The real case screens running on fixed data, with nothing saved or sent. */
export function DemoCase() {
  const [tab, setTab] = useState<Tab>("Review");
  const [claims, setClaims] = useState<Claim[]>(DEMO_CLAIMS);
  const [approved, setApproved] = useState(false);

  return (
    <SourceProvider documents={DEMO_DOCUMENTS}>
      <div className="space-y-6">
        <div role="tablist" aria-label="Sample case" className="-mx-4 flex gap-5 overflow-x-auto border-b border-line px-4 sm:mx-0 sm:px-0">
          {TABS.map((name) => (
            <button
              key={name}
              type="button"
              role="tab"
              id={`tab-${name}`}
              aria-selected={tab === name}
              aria-controls="demo-panel"
              onClick={() => setTab(name)}
              className="tab"
            >
              {name}
            </button>
          ))}
        </div>

        <div role="tabpanel" id="demo-panel" aria-labelledby={`tab-${tab}`}>
          {tab === "Review" && (
            <ReviewWorkspace
              initialClaims={claims}
              documents={DEMO_DOCUMENTS}
              lockedReason={approved ? "You approved this case. Reopen it below to change a claim." : null}
              onCheck={async (claim, check) => {
                const result = checkLocally(claim, check);
                if (result.ok) setClaims((current) => current.map((item) => (item.id === claim.id ? result.data : item)));
                return result;
              }}
              renderFooter={(current) => <DemoApproval claims={current} approved={approved} onChange={setApproved} />}
            />
          )}
          {tab === "Overview" && (
            <div className="space-y-8">
              <section>
                <h2 className="mb-2 text-lg font-bold">Draft summary</h2>
                <p className="max-w-prose leading-relaxed whitespace-pre-line">{DEMO_SUMMARY}</p>
              </section>
              <CaseBrief claims={claims} />
            </div>
          )}
          {tab === "Timeline" && <TimelineView claims={claims} incidentDate={DEMO_INCIDENT_DATE} />}
          {tab === "Medical" && <MedicalView claims={claims} />}
          {tab === "Bills" && <BillsView claims={claims} caseCode="SAMPLE" />}
          {tab === "Ask" && <DemoQuestions />}
        </div>
      </div>
    </SourceProvider>
  );
}

function DemoApproval({ claims, approved, onChange }: { claims: Claim[]; approved: boolean; onChange: (approved: boolean) => void }) {
  const remaining = claims.filter((claim) => claim.status === "unreviewed").length;
  return (
    <section aria-labelledby="demo-summary" className="border-t border-line pt-6">
      <h2 id="demo-summary" className="mb-2 text-lg font-bold">
        {approved ? "Approved summary" : "Draft summary"}
      </h2>
      <div className="max-w-3xl space-y-3">
        <SummaryWarning claims={claims} approved={approved} />
        <textarea aria-labelledby="demo-summary" readOnly={approved} rows={12} defaultValue={DEMO_SUMMARY} className="field leading-relaxed" />
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={!approved && remaining > 0}
            onClick={() => onChange(!approved)}
            className={`btn ${approved ? "btn-secondary" : "btn-primary"}`}
          >
            {approved ? "Reopen case" : "Approve Summary"}
          </button>
          {!approved && remaining > 0 && (
            <p className="text-sm text-muted">Check {remaining === 1 ? "the last claim" : `${remaining} more claims`} to unlock approval.</p>
          )}
        </div>
        {approved && (
          <Notice tone="success">
            Approved. In a real workspace, this creates a report listing every claim, its source, and who checked it.{" "}
            <Link href="/login" className="link">
              Log in to a workspace
            </Link>
          </Notice>
        )}
      </div>
    </section>
  );
}

function DemoQuestions() {
  const [asked, setAsked] = useState<number[]>([]);
  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h2 className="label">Ask about these records</h2>
        <p className="mb-3 text-sm text-muted">
          These three answers were prepared in advance. In a workspace, you can type any question and Claude answers from the case documents.
        </p>
        <div className="flex flex-wrap gap-2">
          {DEMO_QUESTIONS.map(({ question }, i) => (
            <button key={question} type="button" disabled={asked.includes(i)} onClick={() => setAsked([i, ...asked])} className="chip disabled:opacity-50">
              {question}
            </button>
          ))}
        </div>
      </div>
      {asked.map((i) => (
        <Answer key={i} item={{ id: String(i), ...DEMO_QUESTIONS[i]! }} />
      ))}
    </div>
  );
}
