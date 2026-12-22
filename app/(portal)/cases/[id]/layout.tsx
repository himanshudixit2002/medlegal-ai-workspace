import { AnalyzePanel } from "@/components/analyze-panel";
import { CaseStatusBadge, UrgencyLabel } from "@/components/badges";
import { SourceProvider } from "@/components/source";
import { CaseTabs } from "@/components/tabs";
import { requireProfile } from "@/lib/auth";
import { getCase, getDocuments } from "@/lib/cases";

export default async function CaseLayout({ children, params }: LayoutProps<"/cases/[id]">) {
  const profile = await requireProfile();
  const { id } = await params;
  const [kase, documents] = await Promise.all([getCase(id), getDocuments(id)]);

  return (
    <SourceProvider documents={documents}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-4" data-no-print>
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-2xl font-bold">{kase.case_code}</h1>
              <CaseStatusBadge status={kase.status} />
            </div>
            <p className="mt-1 flex flex-wrap gap-x-4 text-sm">
              <span>{kase.claimant_alias}</span>
              {kase.structured_output && (
                <>
                  <span>{kase.specialty}</span>
                  <UrgencyLabel urgency={kase.urgency} />
                </>
              )}
            </p>
          </div>
          {profile.role === "staff" && <AnalyzePanel caseId={kase.id} hasOutput={kase.structured_output !== null} />}
        </div>
        <CaseTabs caseId={kase.id} />
        {children}
      </div>
    </SourceProvider>
  );
}
