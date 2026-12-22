import Link from "next/link";
import { requireRole, STAFF_ROLES } from "@/lib/auth/session";

type O = { students: number; onboarded: number; active_7d: number; questions: Record<string, number>; open_reports: number; published_exams: number; exam_attempts_7d: number; independent_review: boolean };
const Q: Record<string, string> = { draft: "ড্রাফ্ট", editor_check: "এডিটর চেক", academic_review: "একাডেমিক রিভিউ", approved: "অনুমোদিত", published: "প্রকাশিত", archived: "আর্কাইভ" };

export default async function AdminHome() {
  const { supabase, roles } = await requireRole([...STAFF_ROLES]);
  const { data, error } = await supabase.rpc("admin_overview");
  const o = data as O | null;
  const card = (label: string, value: number, href?: string) => {
    const body = <><p className="text-2xl font-bold">{value}</p><p className="text-sm text-muted">{label}</p></>;
    const cls = "block rounded-[var(--radius-card)] border border-line bg-surface p-4";
    return href ? <Link key={label} href={href} className={cls}>{body}</Link> : <div key={label} className={cls}>{body}</div>;
  };
  return (
    <main className="space-y-6">
      <div><h1 className="text-2xl font-bold">অ্যাডমিন ড্যাশবোর্ড</h1><p className="text-sm text-muted">আপনার ভূমিকা: {roles.join(", ")}</p></div>
      {!o ? <p role="alert" className="text-sm text-danger">তথ্য আনা যায়নি{error ? `: ${error.message}` : ""}</p> : (
        <>
          <section className="grid grid-cols-2 gap-3 md:grid-cols-3">
            {card("শিক্ষার্থী", o.students, "/admin/students")}
            {card("প্রোফাইল সম্পন্ন", o.onboarded)}
            {card("গত ৭ দিনে সক্রিয়", o.active_7d)}
            {card("প্রকাশিত প্রশ্ন", o.questions.published ?? 0, "/admin/questions?status=published")}
            {card("খোলা রিপোর্ট", o.open_reports, "/admin/reports")}
            {card("৭ দিনে মক পরীক্ষা", o.exam_attempts_7d, "/admin/exams")}
          </section>
          <section>
            <h2 className="mb-2 font-semibold">প্রশ্নের অবস্থা</h2>
            <ul className="flex flex-wrap gap-2 text-sm">{Object.keys(Q).map((k) => (
              <li key={k}><Link href={`/admin/questions?status=${k}`} className="block rounded-xl border border-line bg-surface px-3 py-2">{Q[k]}: <b>{o.questions[k] ?? 0}</b></Link></li>))}</ul>
          </section>
          {!o.independent_review && <p className="rounded-xl border border-amber bg-amber/10 p-3 text-sm">স্বাধীন রিভিউ বন্ধ আছে: একই ব্যক্তি নিজের প্রশ্ন অনুমোদন করতে পারছেন। দল বড় হলে আবার চালু করুন।</p>}
        </>
      )}
    </main>
  );
}
