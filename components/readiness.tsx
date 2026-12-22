import Link from "next/link";
import type { ReadinessStep } from "@/lib/readiness";
import { Icon } from "./icons";

export function Readiness({ caseId, steps }: { caseId: string; steps: ReadinessStep[] }) {
  const done = steps.filter((step) => step.done).length;
  return (
    <section>
      <h2 className="font-bold">
        {done === steps.length ? "Ready to finish" : `${done} of ${steps.length} steps done`}
      </h2>
      <ul className="mt-2 space-y-1.5 text-sm">
        {steps.map((step) => (
          <li key={step.label} className="flex items-start gap-2">
            <Icon name={step.done ? "check" : "circle"} className={`mt-0.5 size-4 ${step.done ? "text-emerald-700" : "text-muted"}`} />
            <span>
              <span className="sr-only">{step.done ? "Done: " : "Not done: "}</span>
              {step.done ? (
                <span className="text-muted">{step.label}</span>
              ) : (
                <Link href={`/cases/${caseId}${step.tab}`} className="hover:underline">
                  <span className="font-semibold">{step.label}</span>
                  <span className="block text-muted">{step.detail}</span>
                </Link>
              )}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
