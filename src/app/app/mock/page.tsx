import Link from "next/link";
import { requireStudent } from "@/lib/auth/session";
import { dhaka } from "@/lib/time";
import type { Overview } from "@/lib/student/bank";
import { startCustomExam, startExam } from "@/lib/exam/actions";
import { Flash, btn, input } from "@/components/admin/Flash";

export const metadata = { title: "মক টেস্ট" };
type Exam = { id: string; title: string; description: string | null; duration_min: number; total: number; negative_fraction: number; marks_per_question: number; ready: boolean; open_attempt: string | null; opens_at: string | null; closes_at: string | null; results_at: string | null; window: "upcoming" | "open" | "closed"; taken: boolean };
type Hist = { id: string; title: string; status: string; submitted_at: string; pending: boolean; score: number | null; max_score: number; correct: number; total: number };

export default async function MockPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const sp = await searchParams;
  const { supabase } = await requireStudent();
  const [{ data }, { data: ov }] = await Promise.all([supabase.rpc("list_exams"), supabase.rpc("syllabus_overview")]);
  const customOpen = (data as { custom_open?: string | null } | null)?.custom_open;
  const chapters = ((ov ?? []) as Overview).flatMap((s) => s.chapters.filter((c) => c.question_count > 0).map((c) => ({ ...c, subject: s.name_bn })));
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
          {(e.opens_at || e.closes_at || e.results_at) && (
            <p className="text-xs text-muted">{e.opens_at && `শুরু: ${dhaka(e.opens_at)} · `}{e.closes_at && `বন্ধ: ${dhaka(e.closes_at)} · `}{e.results_at && `ফল: ${dhaka(e.results_at)}`}</p>
          )}
          {!e.open_attempt && e.taken ? <p className="text-sm text-muted">আপনি পরীক্ষাটি দিয়েছেন।</p>
          : !e.open_attempt && e.window !== "open" ? <p className="text-sm text-muted">{e.window === "upcoming" ? "এখনো শুরু হয়নি।" : "সময় পার হয়ে গেছে।"}</p>
          : e.ready ? (
            <form action={startExam}>
              <input type="hidden" name="id" value={e.id} />
              <button className={btn}>{e.open_attempt ? "চলমান পরীক্ষায় ফিরুন" : "পরীক্ষা শুরু করুন"}</button>
            </form>
          ) : <p className="text-sm text-muted">প্রশ্ন প্রস্তুত হচ্ছে — এখনো শুরু করা যাবে না।</p>}
        </article>
      ))}
      <section className="rounded-[var(--radius-card)] border border-line bg-surface p-4 text-sm">
        <h2 className="font-semibold">নিজের টেস্ট বানান</h2>
        {customOpen ? <Link href={`/app/mock/${customOpen}`} className="mt-2 block font-semibold text-brand underline">চলমান টেস্টে ফিরুন</Link>
        : chapters.length === 0 ? <p className="mt-1 text-muted">প্রশ্ন প্রকাশিত হলে এখানে অধ্যায় বেছে টেস্ট বানানো যাবে।</p> : (
          <form action={startCustomExam} className="mt-2 space-y-3">
            <fieldset><legend>অধ্যায়</legend>
              {chapters.map((c) => <label key={c.id} className="flex min-h-11 items-center gap-2"><input type="checkbox" name="chapter" value={c.id} />{c.subject} · {c.name_bn} ({c.question_count})</label>)}
            </fieldset>
            <div className="grid grid-cols-3 gap-2">
              <label>প্রশ্ন<select name="count" defaultValue="20" className={`${input} mt-1`}>{[5, 10, 20, 30, 50, 100].map((n) => <option key={n}>{n}</option>)}</select></label>
              <label>মিনিট<select name="minutes" defaultValue="20" className={`${input} mt-1`}>{[5, 10, 20, 30, 60, 120].map((n) => <option key={n}>{n}</option>)}</select></label>
              <label>নেগেটিভ<select name="negative" defaultValue="0" className={`${input} mt-1`}><option value="0">নেই</option><option value="0.25">¼</option><option value="0.5">½</option></select></label>
            </div>
            <button className={btn}>টেস্ট শুরু</button>
          </form>
        )}
      </section>
      {history.length > 0 && (
        <section>
          <h2 className="mb-2 font-semibold">আগের পরীক্ষা</h2>
          <ul className="divide-y divide-line rounded-[var(--radius-card)] border border-line bg-surface text-sm">
            {history.map((h) => (
              <li key={h.id}><Link href={`/app/mock/${h.id}`} className="flex min-h-12 items-center justify-between px-4 py-2">
                <span>{h.title}{h.status === "expired" && <span className="ml-2 text-xs text-muted">(সময় শেষ)</span>}</span>
                <span className="font-semibold">{h.pending ? "ফল বাকি" : `${h.score}/${h.max_score}`}</span>
              </Link></li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
