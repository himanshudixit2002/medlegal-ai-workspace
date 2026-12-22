import type { Metadata } from "next";
import { AskPanel } from "@/components/ask-panel";
import { requireProfile } from "@/lib/auth";
import { getCase, getPersonNames } from "@/lib/cases";
import { createClient } from "@/lib/supabase/server";
import type { QuestionRow } from "@/lib/types";

export const metadata: Metadata = { title: "Ask" };

export default async function AskPage({ params }: PageProps<"/cases/[id]/ask">) {
  await requireProfile();
  const kase = await getCase((await params).id);
  const supabase = await createClient();
  const [names, { data, error }] = await Promise.all([
    getPersonNames(),
    supabase
      .from("questions")
      .select("id, question, status, answer, error, asked_by, created_at")
      .eq("case_id", kase.id)
      .eq("status", "answered")
      .order("created_at", { ascending: false })
      .limit(50)
      .overrideTypes<QuestionRow[], { merge: false }>(),
  ]);
  if (error) throw new Error(`Could not load questions: ${error.message}`);

  return (
    <AskPanel
      caseId={kase.id}
      initial={data.map((row) => ({
        id: row.id,
        question: row.question,
        askedBy: row.asked_by ? names[row.asked_by] : undefined,
        answer: row.answer ?? [],
      }))}
    />
  );
}
