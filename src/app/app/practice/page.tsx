import { requireStudent } from "@/lib/auth/session";
import { startPractice } from "@/lib/student/actions";
import { Flash, input, btn } from "@/components/admin/Flash";

export const metadata = { title: "অনুশীলন" };
type Overview = { subject_id: string; name_bn: string; chapters: { id: string; number: number; name_bn: string; paper: string | null; question_count: number }[] }[];

export default async function PracticePage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const sp = await searchParams;
  const { supabase, profile } = await requireStudent();
  const [{ data: ov }, { data: act }] = await Promise.all([supabase.rpc("syllabus_overview"), supabase.rpc("my_activity")]);
  const subjects = ((ov ?? []) as Overview).map((s) => ({ ...s, chapters: s.chapters.filter((c) => c.question_count > 0) })).filter((s) => s.chapters.length);
  const resume = (act as { in_progress?: string | null } | null)?.in_progress;
  return (
    <main className="space-y-5 px-5 py-4">
      <h1 className="text-2xl font-bold">অনুশীলন</h1>
      <Flash error={sp.error} />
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
                  {s.chapters.map((c) => (
                    <option key={c.id} value={`chapter:${c.id}`}>
                      {c.paper ? `${c.paper} · ` : ""}অধ্যায় {c.number}: {c.name_bn} ({c.question_count}টি)
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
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
