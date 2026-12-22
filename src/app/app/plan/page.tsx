import Link from "next/link";
import { redirect } from "next/navigation";
import { requireStudent } from "@/lib/auth/session";
import { studyPlan } from "@/lib/student/plan";
import type { Overview } from "@/lib/student/bank";
import { btn, input, Flash } from "@/components/admin/Flash";

export const metadata = { title: "পড়ার পরিকল্পনা" };

async function save(fd: FormData) {
  "use server";
  const { supabase, user } = await requireStudent();
  const d = String(fd.get("exam_date") ?? "");
  const { error } = await supabase.from("profiles").update({ exam_date: /^\d{4}-\d\d-\d\d$/.test(d) ? d : null }).eq("id", user.id);
  redirect(`/app/plan?${error ? "error=" + encodeURIComponent("তারিখ সংরক্ষণ হয়নি") : "ok=" + encodeURIComponent("সংরক্ষিত")}`);
}

export default async function Plan({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const sp = await searchParams;
  const { supabase, user } = await requireStudent();
  const [{ data: me }, { data: ov }, { data: prog }] = await Promise.all([
    supabase.from("profiles").select("exam_date").eq("id", user.id).single(), supabase.rpc("syllabus_overview"), supabase.rpc("my_progress"),
  ]);
  const done = new Map(((prog as { chapters?: { id: string; answered: number; correct: number }[] } | null)?.chapters ?? []).map((c) => [c.id, c]));
  const chapters = ((ov ?? []) as Overview).flatMap((s) => s.chapters.filter((c) => c.question_count > 0).map((c) => ({
    id: c.id, label: `${s.name_bn} · অধ্যায় ${c.number}: ${c.name_bn}`, answered: done.get(c.id)?.answered ?? 0, correct: done.get(c.id)?.correct ?? 0,
  })));
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Dhaka" });
  const plan = me?.exam_date ? studyPlan(chapters, today, me.exam_date) : null;
  return (
    <main className="space-y-4 px-5 py-4">
      <h1 className="text-2xl font-bold">পড়ার পরিকল্পনা</h1>
      <Flash error={sp.error} ok={sp.ok} />
      <form action={save} className="space-y-2 text-sm">
        <label className="block">পরীক্ষার তারিখ<input type="date" name="exam_date" min={today} defaultValue={me?.exam_date ?? ""} className={`${input} mt-1`} /></label>
        <button className={btn}>সংরক্ষণ</button>
      </form>
      {plan && (chapters.length === 0 ? <p className="text-sm text-muted">প্রশ্ন প্রকাশিত হলে এখানে অধ্যায় ভাগ করে দেওয়া হবে।</p> : (
        <section className="space-y-2 rounded-[var(--radius-card)] border border-line bg-surface p-4 text-sm">
          <p><b>{plan.daysLeft}</b> দিন বাকি · দুর্বল {plan.weak}টি, শুরু হয়নি {plan.fresh}টি অধ্যায়</p>
          {plan.thisWeek.length === 0 ? <p>সব অধ্যায় ছোঁয়া হয়েছে। এখন রিভিশন আর মক টেস্ট।</p> : (
            <><h2 className="font-semibold">এই সপ্তাহে ({plan.perWeek}টি অধ্যায়)</h2>
              <ul className="list-disc pl-5">{plan.thisWeek.map((c) => <li key={c.id}>{c.label}</li>)}</ul>
              <Link href="/app/practice" className="font-semibold text-brand underline">অনুশীলন করুন</Link></>)}
          <p className="text-muted">এটি আনুমানিক ভাগ; শেষ পাঁচ ভাগের এক ভাগ সময় রিভিশনের জন্য রাখা হয়েছে।</p>
        </section>
      ))}
    </main>
  );
}
