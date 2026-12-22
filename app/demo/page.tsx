import type { Metadata } from "next";
import { DemoCase } from "@/components/demo-case";
import { PublicHeader } from "@/components/public-header";
import { DEMO_DOCUMENTS } from "@/lib/demo-case";

export const metadata: Metadata = { title: "Sample case" };

export default function DemoPage() {
  return (
    <>
      <PublicHeader />
      <main className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
        <div>
          <h1 className="text-2xl font-bold">Sample case: Claimant Alder</h1>
          <p className="mt-1 max-w-prose text-sm text-muted">
            A workers&apos; comp shoulder claim with {DEMO_DOCUMENTS.length} fictional documents. The draft was written by hand to match what Claude returns.
            Nothing you do here is saved.
          </p>
        </div>
        <DemoCase />
      </main>
    </>
  );
}
