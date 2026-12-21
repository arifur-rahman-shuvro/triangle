import Link from "next/link";
import { requireRole, STAFF_ROLES } from "@/lib/auth/session";
import { Flash, input, btnGhost, btn } from "@/components/admin/Flash";

export const metadata = { title: "প্রশ্নব্যাংক" };
const STATUS: Record<string, string> = {
  draft: "ড্রাফ্ট", editor_check: "এডিটর চেক", academic_review: "একাডেমিক রিভিউ", approved: "অনুমোদিত", published: "প্রকাশিত", archived: "আর্কাইভ",
};
const PROV: Record<string, string> = {
  board_exact: "হুবহু বোর্ড", board_style: "বোর্ড-ধাঁচ", admin_curated: "কিউরেটেড", adapted: "অভিযোজিত", ai_draft: "এআই খসড়া",
};
const PAGE = 30;

export default async function QuestionsPage({ searchParams }: {
  searchParams: Promise<{ status?: string; q?: string; page?: string; error?: string; ok?: string }>;
}) {
  const sp = await searchParams;
  const { supabase, roles } = await requireRole([...STAFF_ROLES]);
  const page = Math.max(1, Number(sp.page) || 1);
  const status = sp.status && sp.status in STATUS ? sp.status : null;
  const { data, error } = await supabase.rpc("admin_list_questions", {
    _status: status, _chapter: null, _search: sp.q ?? null, _limit: PAGE, _offset: (page - 1) * PAGE,
  });
  const items = (data?.items ?? []) as { id: string; stem_bn: string; status: string; provenance: string; version: number }[];
  const total: number = data?.total ?? 0;
  const canWrite = roles.some((r) => ["super_admin", "academic_admin", "question_editor"].includes(r));
  const qs = (p: number) => `?${new URLSearchParams({ ...(status ? { status } : {}), ...(sp.q ? { q: sp.q } : {}), page: String(p) })}`;
  return (
    <main className="space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">প্রশ্নব্যাংক</h1>
        {canWrite && (
          <span className="flex gap-2">
            <Link href="/admin/questions/import" className={`${btnGhost} flex items-center`}>JSON ইম্পোর্ট</Link>
            <Link href="/admin/questions/new" className={`${btn} flex items-center`}>নতুন প্রশ্ন</Link>
          </span>
        )}
      </div>
      <Flash error={sp.error ?? error?.message} ok={sp.ok} />
      <form className="flex flex-wrap gap-2">
        <input name="q" defaultValue={sp.q} placeholder="প্রশ্নে খুঁজুন" className={`${input} max-w-xs`} />
        <select name="status" defaultValue={status ?? ""} className={`${input} w-44`}>
          <option value="">সব অবস্থা</option>{Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <button className={btnGhost}>ফিল্টার</button>
      </form>
      <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
        {items.length ? items.map((q) => (
          <li key={q.id}>
            <Link href={`/admin/questions/${q.id}`} className="block px-4 py-3">
              <span className="line-clamp-2">{q.stem_bn}</span>
              <span className="text-xs text-muted">{STATUS[q.status]} · {PROV[q.provenance]} · সংস্করণ {q.version}</span>
            </Link>
          </li>
        )) : <li className="px-4 py-8 text-center text-sm text-muted">{total === 0 && !status && !sp.q ? "এখনো কোনো প্রশ্ন নেই।" : "এই ফিল্টারে কোনো প্রশ্ন মেলেনি।"}</li>}
      </ul>
      <div className="flex items-center justify-between text-sm text-muted">
        <span>মোট {total}টি</span>
        <span className="flex gap-3">
          {page > 1 && <Link href={qs(page - 1)}>← আগের</Link>}
          {page * PAGE < total && <Link href={qs(page + 1)}>পরের →</Link>}
        </span>
      </div>
    </main>
  );
}
