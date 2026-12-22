"use client";

import { DEMO_CLAIMS, DEMO_DOCUMENTS } from "@/lib/demo-case";
import { SourceProvider } from "./source";
import { TimelineView } from "./timeline-view";

export function LandingTimeline() {
  return (
    <SourceProvider documents={DEMO_DOCUMENTS}>
      <TimelineView claims={DEMO_CLAIMS} />
    </SourceProvider>
  );
}
