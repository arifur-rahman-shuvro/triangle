import { requireStudent } from "@/lib/auth/session";
import { startPractice } from "@/lib/student/actions";
import { Flash, input, btn } from "@/components/admin/Flash";
import type { Overview, BankFilters } from "@/lib/student/bank";
import Link from "next/link";

export const metadata = { title: "অনুশীলন" };

export default async function PracticePage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const sp = await searchParams;
  const { supabase, profile } = await requireStudent();
  const [{ data: ov }, { data: act }, { data: fl }] = await Promise.all([supabase.rpc("syllabus_overview"), supabase.rpc("my_activity"), supabase.rpc("bank_filters")]);
  const filters = (fl ?? { boards: [], years: [] }) as BankFilters;
  const subjects = ((ov ?? []) as Overview).map((s) => ({ ...s, chapters: s.chapters.filter((c) => c.question_count > 0) })).filter((s) => s.chapters.length);
  const resume = (act as { in_progress?: string | null } | null)?.in_progress;
  return (
    <main className="space-y-5 px-5 py-4">
      <h1 className="text-2xl font-bold">অনুশীলন</h1>
      <Flash error={sp.error} />
      <Link href="/app/bank" className="block text-sm underline">প্রশ্নব্যাংক থেকে প্রশ্ন খুঁজুন →</Link>
      {resume && (
        <a href={`/app/practice/${resume}`} className="block rounded-[var(--radius-card)] border border-brand bg-brand/10 p-4 text-sm font-semibold">
          আগের অসমাপ্ত সেশনটি চালিয়ে যান →
        </a>
      )}
      {subjects.length === 0 ? (
        <section className="rounded-[var(--radius-card)] border border-line bg-surface p-5">
          <h2 className="font-semibold">এখনো প্রশ্ন প্রকাশিত হয়নি</h2>
          <p className="mt-1 text-sm text-muted">
            {profile.track?.toUpperCase()} স্তরের জন্য যাচাইকৃত প্রশ্ন প্রকাশিত হলেই এখানে অধ্যায় অনুযায়ী অনুশীলন শুরু করা যাবে।
          </p>
        </section>
      ) : (
        <form action={startPractice} className="space-y-4 rounded-[var(--radius-card)] border border-line bg-surface p-5">
          <label className="block text-sm font-medium">কী অনুশীলন করবেন
            <select name="scope" className={`${input} mt-1`} defaultValue="quick">
              <option value="quick">দ্রুত অনুশীলন (সব অধ্যায় থেকে এলোমেলো)</option>
              <option value="wrong">আমার ভুল করা প্রশ্ন</option>
              <option value="bookmarks">আমার বুকমার্ক করা প্রশ্ন</option>
              {subjects.map((s) => (
                <optgroup key={s.subject_id} label={s.name_bn}>
                  {s.chapters.flatMap((c) => [
                    <option key={c.id} value={`chapter:${c.id}`}>
                      {c.paper ? `${c.paper} · ` : ""}অধ্যায় {c.number}: {c.name_bn} ({c.question_count}টি)
                    </option>,
                    ...c.topics.filter((t) => t.question_count > 0).map((t) => <option key={t.id} value={`topic:${t.id}`}>  — {t.name_bn} ({t.question_count}টি)</option>),
                  ])}
                </optgroup>
              ))}
            </select>
          </label>
          <label className="block text-sm font-medium">কাঠিন্য
            <select name="difficulty" defaultValue="" className={`${input} mt-1`}><option value="">সব</option><option value="1">সহজ</option><option value="2">মধ্যম</option><option value="3">কঠিন</option></select>
          </label>
          {filters.boards.length > 0 && (
            <div className="grid grid-cols-2 gap-3 text-sm font-medium">
              <label>বোর্ড<select name="board" defaultValue="" className={`${input} mt-1`}><option value="">সব</option>{filters.boards.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
              <label>সাল<select name="year" defaultValue="" className={`${input} mt-1`}><option value="">সব</option>{filters.years.map((y) => <option key={y} value={y}>{y}</option>)}</select></label>
            </div>
          )}
          <label className="block text-sm font-medium">প্রশ্ন সংখ্যা
            <select name="count" defaultValue="10" className={`${input} mt-1`}>
              {[5, 10, 20, 30, 50].map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
          <fieldset className="text-sm">
            <legend className="font-medium">উত্তর দেখার সময়</legend>
            <label className="mt-1 flex min-h-11 items-center gap-2"><input type="radio" name="feedback" value="instant" defaultChecked /> প্রতিটি উত্তরের সাথে সাথে (শিখতে সুবিধা)</label>
            <label className="flex min-h-11 items-center gap-2"><input type="radio" name="feedback" value="end" /> শেষে একসাথে (পরীক্ষার মতো)</label>
          </fieldset>
          <button className={btn}>শুরু করুন</button>
        </form>
      )}
    </main>
  );
}
