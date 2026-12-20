import { requireRole } from "@/lib/auth/session";
import { QuestionForm } from "@/components/admin/QuestionForm";
import { Flash } from "@/components/admin/Flash";
import { loadQuestionChoices } from "@/lib/admin/questionData";

export const metadata = { title: "নতুন প্রশ্ন" };

export default async function NewQuestion({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const sp = await searchParams;
  const { supabase } = await requireRole(["super_admin", "academic_admin", "question_editor"]);
  const choices = await loadQuestionChoices(supabase);
  return (
    <main>
      <h1 className="mb-4 text-2xl font-bold">নতুন প্রশ্ন</h1>
      <Flash error={sp.error} />
      <QuestionForm {...choices} />
    </main>
  );
}
