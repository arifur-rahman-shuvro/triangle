import Link from "next/link";
import { requireStudent } from "@/lib/auth/session";
import { startExam } from "@/lib/exam/actions";
import { Flash, btn } from "@/components/admin/Flash";

export const metadata = { title: "মক টেস্ট" };
type Exam = { id: string; title: string; description: string | null; duration_min: number; total: number; negative_fraction: number; marks_per_question: number; ready: boolean; open_attempt: string | null };
type Hist = { id: string; title: string; status: string; submitted_at: string; score: number; max_score: number; correct: number; total: number };

export default async function MockPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const sp = await searchParams;
  const { supabase } = await requireStudent();
  const { data } = await supabase.rpc("list_exams");
  const exams = ((data as { exams?: Exam[] })?.exams ?? []);
  const history = ((data as { history?: Hist[] })?.history ?? []);
  return (
    <main className="space-y-5 px-5 py-4">
      <h1 className="text-2xl font-bold">মক টেস্ট</h1>
      <Flash error={sp.error} />
      {exams.length === 0 ? (
        <p className="rounded-[var(--radius-card)] border border-line bg-surface p-5 text-sm text-muted">এখনো কোনো মক পরীক্ষা প্রকাশিত হয়নি।</p>
      ) : exams.map((e) => (
        <article key={e.id} className="space-y-2 rounded-[var(--radius-card)] border border-line bg-surface p-4">
          <h2 className="font-semibold">{e.title}</h2>
          {e.description && <p className="text-sm text-muted">{e.description}</p>}
          <p className="text-sm">{e.total}টি প্রশ্ন · {e.duration_min} মিনিট · {e.negative_fraction > 0 ? `ভুল উত্তরে ${e.negative_fraction * e.marks_per_question} নম্বর কাটা যাবে` : "নেগেটিভ মার্কিং নেই"}</p>
          {e.ready ? (
            <form action={startExam}>
              <input type="hidden" name="id" value={e.id} />
              <button className={btn}>{e.open_attempt ? "চলমান পরীক্ষায় ফিরুন" : "পরীক্ষা শুরু করুন"}</button>
            </form>
          ) : <p className="text-sm text-muted">প্রশ্ন প্রস্তুত হচ্ছে — এখনো শুরু করা যাবে না।</p>}
        </article>
      ))}
      {history.length > 0 && (
        <section>
          <h2 className="mb-2 font-semibold">আগের পরীক্ষা</h2>
          <ul className="divide-y divide-line rounded-[var(--radius-card)] border border-line bg-surface text-sm">
            {history.map((h) => (
              <li key={h.id}><Link href={`/app/mock/${h.id}`} className="flex min-h-12 items-center justify-between px-4 py-2">
                <span>{h.title}{h.status === "expired" && <span className="ml-2 text-xs text-muted">(সময় শেষ)</span>}</span>
                <span className="font-semibold">{h.score}/{h.max_score}</span>
              </Link></li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
