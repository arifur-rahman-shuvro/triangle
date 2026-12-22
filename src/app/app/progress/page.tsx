import Link from "next/link";
import { requireStudent } from "@/lib/auth/session";
import { startRevision } from "@/lib/student/actions";
import { Flash, btn } from "@/components/admin/Flash";
import { REASONS } from "@/lib/student/mistakes";
import { level } from "@/lib/student/mastery";

export const metadata = { title: "অগ্রগতি" };
type Row = { id: string; name: string; answered: number; correct: number };
type Chapter = Row & { subject: string; number: number; unique_questions: number; days: number };
type Topic = Row & { chapter_id: string };
type Progress = { chapters: Chapter[]; topics: Topic[]; revision: { due: number; later: number; next_due: string | null } };

export default async function ProgressPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const sp = await searchParams;
  const { supabase } = await requireStudent();
  const { data, error } = await supabase.rpc("my_progress");
  const p = (data ?? { chapters: [], topics: [], revision: { due: 0, later: 0, next_due: null } }) as Progress;
  const { data: why } = await supabase.from("mistake_reasons").select("reason");
  const reasonCounts = Object.entries(REASONS).map(([k, v]) => [v, why?.filter((w) => w.reason === k).length ?? 0] as const).filter(([, n]) => n > 0);
  const subjects = [...new Set(p.chapters.map((c) => c.subject))];
  return (
    <main className="space-y-5 px-5 py-4">
      <h1 className="text-2xl font-bold">অগ্রগতি</h1>
      <Flash error={sp.error ?? (error ? "অগ্রগতি আনা যায়নি।" : undefined)} />
      <section className="space-y-2 rounded-[var(--radius-card)] border border-line bg-surface p-4">
        <h2 className="font-semibold">পুনরায় দেখা (রিভিশন)</h2>
        <p className="text-sm text-muted">ভুল করা প্রশ্ন ১, ৩, ৭ ও ১৪ দিন পরপর ফিরে আসে। চারটি আলাদা ধাপে সঠিক হলে তালিকা থেকে সরে যায়।</p>
        {p.revision.due > 0 ? (
          <form action={startRevision}><button className={btn}>আজকের {p.revision.due}টি প্রশ্ন ঝালাই করুন</button></form>
        ) : (
          <p className="text-sm">আজ কোনো প্রশ্ন বাকি নেই।{p.revision.next_due && ` পরেরটি ${new Date(p.revision.next_due).toLocaleDateString("bn-BD", { day: "numeric", month: "long", timeZone: "UTC" })}।`}</p>
        )}
      </section>
      {reasonCounts.length > 0 && (
        <section className="rounded-[var(--radius-card)] border border-line bg-surface p-4 text-sm">
          <h2 className="font-semibold">ভুলের কারণ (আপনার দেওয়া)</h2>
          <ul>{reasonCounts.map(([l, n]) => <li key={l} className="flex justify-between"><span>{l}</span><span>{n}টি প্রশ্ন</span></li>)}</ul>
        </section>
      )}
      {p.chapters.length === 0 ? (
        <p className="rounded-[var(--radius-card)] border border-line bg-surface p-5 text-sm text-muted">
          এখনো কোনো উত্তর নেই। <Link href="/app/practice" className="underline">অনুশীলন শুরু করুন</Link> — আসল তথ্য জমলে এখানে দেখা যাবে।
        </p>
      ) : subjects.map((s) => (
        <section key={s} className="space-y-2">
          <h2 className="font-semibold">{s}</h2>
          {p.chapters.filter((c) => c.subject === s).map((c) => {
            const l = level(c.answered, c.correct, c.days);
            const topics = p.topics.filter((t) => t.chapter_id === c.id);
            return (
              <article key={c.id} className="rounded-[var(--radius-card)] border border-line bg-surface p-4 text-sm">
                <div className="flex justify-between gap-3"><p className="font-medium">অধ্যায় {c.number}: {c.name}</p><span className={`shrink-0 text-xs font-semibold ${l.cls}`}>{l.label}</span></div>
                <p className="mt-1 text-muted">{c.answered}টি উত্তরে {c.correct}টি সঠিক · {c.unique_questions}টি ভিন্ন প্রশ্ন</p>
                {l.percent !== null && (
                  <div className="mt-2 h-2 rounded-full bg-surface-2" role="img" aria-label={`শুদ্ধতা ${l.percent}%`}>
                    <div className="h-2 rounded-full bg-teal" style={{ width: `${l.percent}%` }} />
                  </div>
                )}
                {topics.length > 0 && <ul className="mt-2 space-y-1 text-muted">{topics.map((t) => <li key={t.id} className="flex justify-between gap-3"><span>{t.name}</span><span>{t.correct}/{t.answered}</span></li>)}</ul>}
              </article>
            );
          })}
        </section>
      ))}
      <p className="text-xs text-muted">সংখ্যাগুলো আপনার আসল উত্তর থেকে গোনা। “আয়ত্তে” ও “দুর্বল” চিহ্ন একটি আনুমানিক ধারণা: আয়ত্তে = ২ বা বেশি দিনে অন্তত ১০টি উত্তর ও ৮০%+ সঠিক; দুর্বল = অন্তত ৫টি উত্তরে ৬০%-এর কম।</p>
    </main>
  );
}
