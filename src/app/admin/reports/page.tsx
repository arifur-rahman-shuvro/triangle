import { requireRole } from "@/lib/auth/session";
import { resolveReport } from "@/lib/student/actions";
import { Flash, input, btn, btnGhost } from "@/components/admin/Flash";
import Link from "next/link";

export const metadata = { title: "রিপোর্ট" };
const REASON: Record<string, string> = { wrong_answer: "উত্তর ভুল", typo: "টাইপো", unclear: "অস্পষ্ট", out_of_syllabus: "সিলেবাসের বাইরে", other: "অন্যান্য" };
type Rep = { id: string; question_id: string; reason: string; note: string | null; stem: string; created_at: string; open_for_question: number };

export default async function Reports({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string }> }) {
  const sp = await searchParams;
  const { supabase } = await requireRole(["super_admin", "academic_admin", "question_editor", "reviewer", "support"]);
  const { data, error } = await supabase.rpc("list_reports", { _status: "open" });
  const items = (data ?? []) as Rep[];
  return (
    <main className="space-y-4">
      <h1 className="text-2xl font-bold">শিক্ষার্থীদের রিপোর্ট</h1>
      <Flash error={sp.error ?? error?.message} ok={sp.ok} />
      {items.length === 0 && <p className="text-sm text-muted">কোনো খোলা রিপোর্ট নেই।</p>}
      {items.map((r) => (
        <article key={r.id} className="space-y-2 rounded-[var(--radius-card)] border border-line bg-surface p-4 text-sm">
          <p className="font-semibold">{REASON[r.reason] ?? r.reason}{r.open_for_question > 1 && ` · এই প্রশ্নে খোলা রিপোর্ট ${r.open_for_question}টি`}</p>
          <p>{r.stem}</p>
          {r.note && <p className="text-muted">“{r.note}”</p>}
          <Link className="underline" href={`/admin/questions/${r.question_id}`}>প্রশ্ন খুলুন</Link>
          <form action={resolveReport} className="flex flex-wrap gap-2">
            <input type="hidden" name="id" value={r.id} />
            <input name="note" placeholder="নোট (ঐচ্ছিক)" className={`${input} max-w-xs`} />
            <button name="status" value="resolved" className={btn}>সমাধান হয়েছে</button>
            <button name="status" value="dismissed" className={btnGhost}>বাতিল</button>
          </form>
        </article>
      ))}
    </main>
  );
}
