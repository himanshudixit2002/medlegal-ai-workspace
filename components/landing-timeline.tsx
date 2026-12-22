"use client";

import { DEMO_CLAIMS, DEMO_DOCUMENTS, DEMO_INCIDENT_DATE } from "@/lib/demo-case";
import { SourceProvider } from "./source";
import { TimelineView } from "./timeline-view";

export function LandingTimeline() {
  return (
    <SourceProvider documents={DEMO_DOCUMENTS}>
      <TimelineView claims={DEMO_CLAIMS} incidentDate={DEMO_INCIDENT_DATE} />
    </SourceProvider>
  );
}
