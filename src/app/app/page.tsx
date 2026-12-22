import Link from "next/link";
import { cookies } from "next/headers";
import { dhaka } from "@/lib/time";
import { redirect } from "next/navigation";
import { requireStudent } from "@/lib/auth/session";
import { startDaily } from "@/lib/student/engagement";
import { logout } from "@/lib/auth/actions";

export const metadata = { title: "হোম" };

export default async function Dashboard() {
  const { supabase, profile, user } = await requireStudent();
  const { count: staffRoles } = await supabase.from("user_roles").select("role", { count: "exact", head: true }).eq("user_id", user.id);
  if (!profile.onboarded) redirect("/app/onboarding");
  const [{ data }, { data: prog }, { data: news }] = await Promise.all([supabase.rpc("my_activity"), supabase.rpc("my_progress"),
    supabase.from("announcements").select("id,title,body,track").or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`).order("published_at", { ascending: false }).limit(10)]);
  // staff can read every announcement through RLS, so filter for this student view too
  const notices = (news ?? []).filter((n) => !n.track || n.track === profile.track).slice(0, 3);
  const due = (prog as { revision?: { due: number } } | null)?.revision?.due ?? 0;
  const a = data as { today_answered: number; total_answered: number; total_correct: number; streak_days: number; daily_goal: number | null; in_progress: string | null } | null;
  const { data: fl } = await supabase.rpc("bank_filters");
  const latestBoardYear = Math.max(0, ...((fl as { years?: number[] } | null)?.years ?? [])) || null;
  const muted = ((await cookies()).get("trivuz-mute")?.value ?? "").split(".");
  const { data: ex } = muted.includes("exam") ? { data: null } : await supabase.rpc("list_exams");
  type Soon = { id: string; title: string; window: string; opens_at: string | null; closes_at: string | null; taken: boolean };
  const upcoming = ((ex as { exams?: Soon[] } | null)?.exams ?? [])
    .filter((e) => !e.taken && ((e.window === "upcoming" && e.opens_at) || (e.window === "open" && e.closes_at))).slice(0, 2);
  const has = (a?.total_answered ?? 0) > 0;
  return (
    <main className="space-y-5 px-5 py-4">
      <section>
        <p className="text-sm text-muted">{profile.track?.toUpperCase()} · শ্রেণি {profile.class_level} · {profile.group_name}</p>
        <h1 className="text-2xl font-bold">হ্যালো, {profile.display_name}</h1>
      </section>
      {notices.map((n) => (
        <section key={n.id} className="rounded-[var(--radius-card)] border border-brand/40 bg-brand/5 p-4 text-sm">
          <h2 className="font-semibold">{n.title}</h2><p className="mt-1 whitespace-pre-wrap">{n.body}</p>
        </section>
      ))}
      {has && a ? (
        <section className="grid grid-cols-3 gap-3 text-center">
          <div className="rounded-[var(--radius-card)] border border-line bg-surface p-3"><p className="text-xl font-bold">{a.today_answered}{a.daily_goal ? `/${a.daily_goal}` : ""}</p><p className="text-xs text-muted">আজকের প্রশ্ন</p></div>
          <div className="rounded-[var(--radius-card)] border border-line bg-surface p-3"><p className="text-xl font-bold">{a.streak_days}</p><p className="text-xs text-muted">ধারাবাহিক দিন</p><p className="text-[10px] text-muted">সপ্তাহে ১ দিন বিরতি মাফ</p></div>
          <div className="rounded-[var(--radius-card)] border border-line bg-surface p-3"><p className="text-xl font-bold">{a.total_answered}</p><p className="text-xs text-muted">মোট উত্তর</p></div>
          {a.total_answered >= 10 && <p className="col-span-3 text-xs text-muted">সামগ্রিক শুদ্ধতা {Math.round((a.total_correct / a.total_answered) * 100)}% (পরিমাপকৃত, {a.total_answered}টি উত্তরের ভিত্তিতে)</p>}
        </section>
      ) : (
        <section className="rounded-[var(--radius-card)] border border-line bg-surface p-5">
          <h2 className="font-semibold">শুরু করার জন্য প্রস্তুত</h2>
          <p className="mt-1 text-sm text-muted">প্রথম অনুশীলন শেষ করলে এখানে আপনার আসল অগ্রগতি দেখা যাবে। কোনো সংখ্যা আগে থেকে বানানো দেখানো হয় না।</p>
        </section>
      )}
      {!muted.includes("exam") && upcoming.map((e) => (
        <Link key={e.id} href="/app/mock" className="block rounded-[var(--radius-card)] border border-brand p-4 text-sm font-semibold">
          {e.title} — {e.window === "upcoming" && e.opens_at ? `শুরু ${dhaka(e.opens_at)}` : `চলছে, বন্ধ ${dhaka(e.closes_at!)}`} →
        </Link>
      ))}
      {due > 0 && !muted.includes("revision") && (
        <Link href="/app/progress" className="block rounded-[var(--radius-card)] border border-amber bg-amber/10 p-4 text-sm font-semibold">
          আজ পুনরায় দেখার জন্য {due}টি প্রশ্ন আছে →
        </Link>
      )}
      <Link href={a?.in_progress ? `/app/practice/${a.in_progress}` : "/app/practice"} className="flex h-12 items-center justify-center rounded-xl bg-brand font-semibold text-brand-ink">
        {a?.in_progress ? "অসমাপ্ত সেশন চালিয়ে যান" : "অনুশীলন শুরু করুন"}
      </Link>
      <form action={startDaily}><button className="h-12 w-full rounded-xl border border-brand font-semibold text-brand">আজকের চ্যালেঞ্জ (১০টি প্রশ্ন)</button></form>
      <div className="grid grid-cols-2 gap-3 text-sm">
        <Link href="/app/plan" className="rounded-[var(--radius-card)] border border-line bg-surface p-4 font-medium">পড়ার পরিকল্পনা →</Link>
        <Link href="/app/challenge" className="rounded-[var(--radius-card)] border border-line bg-surface p-4 font-medium">বন্ধুকে চ্যালেঞ্জ →</Link>
        {latestBoardYear && <Link href={`/app/bank?year=${latestBoardYear}`} className="col-span-2 rounded-[var(--radius-card)] border border-line bg-surface p-4 font-medium">{latestBoardYear} সালের বোর্ড প্রশ্ন →</Link>}
        <Link href="/app/rewards" className="rounded-[var(--radius-card)] border border-line bg-surface p-4 font-medium">পয়েন্ট ও ব্যাজ →</Link>
        <Link href="/app/downloads" className="rounded-[var(--radius-card)] border border-line bg-surface p-4 font-medium">অফলাইন ডাউনলোড →</Link>
      </div>
      <div className="flex flex-wrap gap-4 text-sm">
        <Link href="/app/profile" className="underline">প্রোফাইল</Link>
        <Link href="/app/settings" className="underline">সেটিংস</Link>
        {!!staffRoles && <Link href="/admin" className="font-semibold text-brand underline">অ্যাডমিন প্যানেল</Link>}
      </div>
      <form action={logout}>
        <button className="h-11 rounded-xl border border-line px-4 text-sm">লগআউট</button>
      </form>
    </main>
  );
}
