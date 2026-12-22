import { requireRole } from "@/lib/auth/session";
import { setStudentStatus } from "@/lib/admin/people";
import { Flash, input, btnGhost } from "@/components/admin/Flash";
import Link from "next/link";

export const metadata = { title: "শিক্ষার্থী" };
type S = { id: string; name: string; email: string; track: string | null; class_level: number | null; status: string; joined: string; last_answer: string | null };
const day = (d: string) => new Date(d).toLocaleDateString("bn-BD", { timeZone: "Asia/Dhaka" });
const PAGE = 30;

export default async function Students({ searchParams }: { searchParams: Promise<{ q?: string; page?: string; error?: string; ok?: string }> }) {
  const sp = await searchParams;
  const { supabase, roles } = await requireRole(["super_admin", "academic_admin", "support"]);
  const page = Math.max(1, Number(sp.page) || 1);
  const { data, error } = await supabase.rpc("admin_list_students", { _search: sp.q ?? null, _limit: PAGE, _offset: (page - 1) * PAGE });
  const items = ((data as { items?: S[] })?.items ?? []);
  const total = (data as { total?: number })?.total ?? 0;
  const canModerate = roles.includes("super_admin") || roles.includes("support");
  const link = (p: number) => `/admin/students?page=${p}${sp.q ? `&q=${encodeURIComponent(sp.q)}` : ""}`;
  return (
    <main className="space-y-4">
      <h1 className="text-2xl font-bold">শিক্ষার্থী ({total})</h1>
      <Flash error={sp.error ?? error?.message} ok={sp.ok} />
      <form className="flex gap-2"><input name="q" defaultValue={sp.q} placeholder="নাম, অথবা পূর্ণ ইমেইল" aria-label="খুঁজুন" className={`${input} max-w-sm`} /><button className={btnGhost}>খুঁজুন</button></form>
      {items.length === 0 && <p className="text-sm text-muted">কোনো শিক্ষার্থী পাওয়া যায়নি।</p>}
      {items.map((s) => (
        <article key={s.id} className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-card)] border border-line bg-surface p-4 text-sm">
          <div>
            <p className="font-semibold">{s.name} {s.status === "suspended" && <span className="text-danger">(স্থগিত)</span>}</p>
            <p className="text-muted">{s.email} · {s.track?.toUpperCase() ?? "স্তর বাছেনি"}{s.class_level ? ` · শ্রেণি ${s.class_level}` : ""}</p>
            <p className="text-muted">যোগ দিয়েছেন {day(s.joined)} · শেষ অনুশীলন {s.last_answer ? day(s.last_answer) : "নেই"}</p>
          </div>
          {canModerate && (
            <form action={setStudentStatus}>
              <input type="hidden" name="id" value={s.id} />
              <button name="status" value={s.status === "active" ? "suspended" : "active"} className={btnGhost}>{s.status === "active" ? "স্থগিত করুন" : "সক্রিয় করুন"}</button>
            </form>
          )}
        </article>
      ))}
      <div className="flex gap-3 text-sm">
        {page > 1 && <Link href={link(page - 1)} className="underline">আগের পাতা</Link>}
        {page * PAGE < total && <Link href={link(page + 1)} className="underline">পরের পাতা</Link>}
      </div>
    </main>
  );
}
