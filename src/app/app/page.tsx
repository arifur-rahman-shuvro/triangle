import Link from "next/link";
import { redirect } from "next/navigation";
import { requireStudent } from "@/lib/auth/session";
import { logout } from "@/lib/auth/actions";

export const metadata = { title: "হোম" };

export default async function Dashboard() {
  const { supabase, profile } = await requireStudent();
  if (!profile.onboarded) redirect("/app/onboarding");
  const [{ data }, { data: prog }] = await Promise.all([supabase.rpc("my_activity"), supabase.rpc("my_progress")]);
  const due = (prog as { revision?: { due: number } } | null)?.revision?.due ?? 0;
  const a = data as { today_answered: number; total_answered: number; total_correct: number; streak_days: number; daily_goal: number | null; in_progress: string | null } | null;
  const has = (a?.total_answered ?? 0) > 0;
  return (
    <main className="space-y-5 px-5 py-4">
      <section>
        <p className="text-sm text-muted">{profile.track?.toUpperCase()} · শ্রেণি {profile.class_level} · {profile.group_name}</p>
        <h1 className="text-2xl font-bold">হ্যালো, {profile.display_name}</h1>
      </section>
      {has && a ? (
        <section className="grid grid-cols-3 gap-3 text-center">
          <div className="rounded-[var(--radius-card)] border border-line bg-surface p-3"><p className="text-xl font-bold">{a.today_answered}{a.daily_goal ? `/${a.daily_goal}` : ""}</p><p className="text-xs text-muted">আজকের প্রশ্ন</p></div>
          <div className="rounded-[var(--radius-card)] border border-line bg-surface p-3"><p className="text-xl font-bold">{a.streak_days}</p><p className="text-xs text-muted">ধারাবাহিক দিন</p></div>
          <div className="rounded-[var(--radius-card)] border border-line bg-surface p-3"><p className="text-xl font-bold">{a.total_answered}</p><p className="text-xs text-muted">মোট উত্তর</p></div>
          {a.total_answered >= 10 && <p className="col-span-3 text-xs text-muted">সামগ্রিক শুদ্ধতা {Math.round((a.total_correct / a.total_answered) * 100)}% (পরিমাপকৃত, {a.total_answered}টি উত্তরের ভিত্তিতে)</p>}
        </section>
      ) : (
        <section className="rounded-[var(--radius-card)] border border-line bg-surface p-5">
          <h2 className="font-semibold">শুরু করার জন্য প্রস্তুত</h2>
          <p className="mt-1 text-sm text-muted">প্রথম অনুশীলন শেষ করলে এখানে আপনার আসল অগ্রগতি দেখা যাবে। কোনো সংখ্যা আগে থেকে বানানো দেখানো হয় না।</p>
        </section>
      )}
      {due > 0 && (
        <Link href="/app/progress" className="block rounded-[var(--radius-card)] border border-amber bg-amber/10 p-4 text-sm font-semibold">
          আজ পুনরায় দেখার জন্য {due}টি প্রশ্ন আছে →
        </Link>
      )}
      <Link href={a?.in_progress ? `/app/practice/${a.in_progress}` : "/app/practice"} className="flex h-12 items-center justify-center rounded-xl bg-brand font-semibold text-brand-ink">
        {a?.in_progress ? "অসমাপ্ত সেশন চালিয়ে যান" : "অনুশীলন শুরু করুন"}
      </Link>
      <form action={logout}>
        <button className="h-11 rounded-xl border border-line px-4 text-sm">লগআউট</button>
      </form>
    </main>
  );
}
