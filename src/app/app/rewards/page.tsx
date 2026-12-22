import { requireStudent } from "@/lib/auth/session";
import { league } from "@/lib/student/plan";
import { setLeaderboard } from "@/lib/student/engagement";

export const metadata = { title: "পয়েন্ট ও ব্যাজ" };
const BADGE: Record<string, [string, string]> = {
  first_answer: ["প্রথম পদক্ষেপ", "প্রথম উত্তর দিন"], hundred: ["শতক", "১০০টি উত্তর দিন"], streak7: ["সাত দিন", "টানা ৭ দিন অনুশীলন"],
  first_exam: ["পরীক্ষার্থী", "একটি মক পরীক্ষা শেষ করুন"], chapter_master: ["অধ্যায় আয়ত্ত", "একটি অধ্যায়ে ২ দিনে ১০+ উত্তর, ৮০%+ সঠিক"],
};
type R = { xp_total: number; xp_week: number; best_streak: number; leaderboard_visible: boolean; badges: { id: string; earned: boolean }[] };
type Row = { rank: number; alias: string; xp: number; me: boolean };

export default async function RewardsPage() {
  const { supabase } = await requireStudent();
  const [{ data }, { data: board }] = await Promise.all([supabase.rpc("my_rewards"), supabase.rpc("weekly_leaderboard")]);
  const r = data as R | null;
  const rows = (board ?? []) as Row[];
  if (!r) return <main className="px-5 py-4 text-sm">তথ্য আনা যায়নি।</main>;
  return (
    <main className="space-y-5 px-5 py-4">
      <h1 className="text-2xl font-bold">পয়েন্ট ও ব্যাজ</h1>
      <section className="grid grid-cols-3 gap-3 text-center">
        {[["মোট পয়েন্ট", r.xp_total], ["গত ৭ দিন", r.xp_week], ["সেরা স্ট্রিক", r.best_streak]].map(([l, v]) => (
          <div key={String(l)} className="rounded-[var(--radius-card)] border border-line bg-surface p-3"><p className="text-xl font-bold">{v}</p><p className="text-xs text-muted">{l}</p></div>))}
      </section>
      <p className="rounded-xl bg-surface-2 p-3 text-sm">এই ৭ দিনের লিগ: <b>{league(r.xp_week).name}</b>{league(r.xp_week).next && ` · ${league(r.xp_week).next!.name} হতে আর ${league(r.xp_week).next!.need} পয়েন্ট`}</p>
      <p className="text-xs text-muted">দিনে কোনো প্রশ্ন প্রথমবার সঠিক হলে ১০ পয়েন্ট (দিনে সর্বোচ্চ ৩০০), দৈনিক চ্যালেঞ্জ শেষ করলে আরও ৫০। অফলাইন উত্তরে পয়েন্ট নেই।</p>
      <section className="grid grid-cols-2 gap-3">
        {r.badges.map((b) => (
          <div key={b.id} className={`rounded-[var(--radius-card)] border p-3 text-sm ${b.earned ? "border-amber bg-amber/10" : "border-line bg-surface text-muted"}`}>
            <p className="font-semibold">{BADGE[b.id]?.[0] ?? b.id}</p><p className="text-xs">{b.earned ? "অর্জিত" : BADGE[b.id]?.[1]}</p>
          </div>))}
      </section>
      <section className="space-y-2 rounded-[var(--radius-card)] border border-line bg-surface p-4 text-sm">
        <h2 className="font-semibold">সাপ্তাহিক তালিকা</h2>
        <p className="text-muted">নাম দেখানো হয় না, শুধু একটি সাংকেতিক পরিচয়। আপনি না চাইলে তালিকায় থাকবেন না।</p>
        <form action={setLeaderboard}>
          <input type="hidden" name="visible" value={r.leaderboard_visible ? "false" : "true"} />
          <button className="h-11 rounded-xl border border-line px-4">{r.leaderboard_visible ? "তালিকা থেকে সরে যান" : "তালিকায় যোগ দিন"}</button>
        </form>
        {rows.length === 0 ? <p className="text-muted">এই সপ্তাহে তালিকায় এখনো কেউ নেই।</p> : (
          <ol className="divide-y divide-line">{rows.map((x) => (
            <li key={x.alias} className={`flex justify-between py-2 ${x.me ? "font-semibold text-brand" : ""}`}><span>{x.rank}. {x.alias}{x.me && " (আপনি)"}</span><span>{x.xp}</span></li>))}</ol>)}
      </section>
    </main>
  );
}
