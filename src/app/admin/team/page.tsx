import { requireRole, STAFF_ROLES } from "@/lib/auth/session";
import { setRole, setIndependentReview } from "@/lib/admin/people";
import { Flash, input, btn, btnGhost } from "@/components/admin/Flash";

export const metadata = { title: "দল ও ভূমিকা" };
type M = { user_id: string; email: string; roles: string[] };

export default async function Team({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string }> }) {
  const sp = await searchParams;
  const { supabase } = await requireRole(["super_admin"]);
  const [{ data, error }, { data: ov }] = await Promise.all([supabase.rpc("admin_list_staff"), supabase.rpc("admin_overview")]);
  const team = (data ?? []) as M[];
  const independent = (ov as { independent_review?: boolean } | null)?.independent_review ?? true;
  return (
    <main className="space-y-8">
      <h1 className="text-2xl font-bold">দল ও ভূমিকা</h1>
      <Flash error={sp.error ?? error?.message} ok={sp.ok} />
      <section className="space-y-2">
        {team.map((m) => (
          <article key={m.user_id} className="rounded-[var(--radius-card)] border border-line bg-surface p-4 text-sm">
            <p className="font-semibold">{m.email}</p>
            <ul className="mt-2 flex flex-wrap gap-2">{m.roles.map((r) => (
              <li key={r}><form action={setRole}>
                <input type="hidden" name="email" value={m.email} /><input type="hidden" name="role" value={r} /><input type="hidden" name="grant" value="false" />
                <button className={btnGhost} aria-label={`${m.email} থেকে ${r} সরান`}>{r} ✕</button>
              </form></li>))}</ul>
          </article>))}
      </section>
      <section>
        <h2 className="mb-2 font-semibold">ভূমিকা দিন</h2>
        <form action={setRole} className="flex max-w-xl flex-col gap-2 sm:flex-row">
          <input type="hidden" name="grant" value="true" />
          <input name="email" type="email" required placeholder="রেজিস্টার করা ইমেইল" aria-label="ইমেইল" className={input} />
          <select name="role" aria-label="ভূমিকা" defaultValue="question_editor" className={input}>{STAFF_ROLES.map((r) => <option key={r}>{r}</option>)}</select>
          <button className={btn}>দিন</button>
        </form>
      </section>
      <section className="space-y-2 rounded-[var(--radius-card)] border border-line bg-surface p-4 text-sm">
        <h2 className="font-semibold">স্বাধীন রিভিউ: {independent ? "চালু" : "বন্ধ"}</h2>
        <p className="text-muted">চালু থাকলে লেখক, এডিটর চেক ও অনুমোদন তিনজন আলাদা ব্যক্তিকে করতে হয়। একা কাজ করলে সাময়িক বন্ধ রাখা যায়; তখন প্রশ্নের ভুল ধরার দ্বিতীয় চোখ থাকে না। প্রতিটি পরিবর্তন অডিট লগে থাকে।</p>
        <form action={setIndependentReview}>
          <button name="value" value={independent ? "false" : "true"} className={btnGhost}>{independent ? "বন্ধ করুন" : "চালু করুন"}</button>
        </form>
      </section>
    </main>
  );
}
