import Link from "next/link";
import { redirect } from "next/navigation";
import { requireStudent } from "@/lib/auth/session";
import { RichText } from "@/components/RichText";
import { input, btn } from "@/components/admin/Flash";
import { PROVENANCE_LABEL, type BankResult, type BankFilters, type Overview } from "@/lib/student/bank";

export const metadata = { title: "প্রশ্নব্যাংক" };
const PAGE = 20;
const UUID = /^[0-9a-f-]{36}$/i;
type SP = { q?: string; scope?: string; state?: string; board?: string; year?: string; difficulty?: string; page?: string };

export default async function BankPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const { supabase } = await requireStudent();
  const [kind, id] = (sp.scope ?? "").split(":");
  const scopeId = UUID.test(id ?? "") ? id : null;
  const page = Math.max(1, Number(sp.page) || 1);
  const [{ data, error }, { data: ov }, { data: fl }] = await Promise.all([
    supabase.rpc("browse_questions", {
      _subject: kind === "subject" ? scopeId : null, _chapter: kind === "chapter" ? scopeId : null, _topic: kind === "topic" ? scopeId : null,
      _board: UUID.test(sp.board ?? "") ? sp.board : null, _year: Number(sp.year) || null, _difficulty: Number(sp.difficulty) || null,
      _state: ["unattempted", "incorrect", "bookmarked"].includes(sp.state ?? "") ? sp.state : "all",
      _search: sp.q?.slice(0, 100) || null, _limit: PAGE, _offset: (page - 1) * PAGE,
    }),
    supabase.rpc("syllabus_overview"), supabase.rpc("bank_filters"),
  ]);
  if (error?.message === "exam_in_progress") redirect("/app/mock?error=" + encodeURIComponent("পরীক্ষা চলাকালে প্রশ্নব্যাংক বন্ধ থাকে।"));
  const res = (data ?? { total: 0, items: [] }) as BankResult;
  const subjects = (ov ?? []) as Overview;
  const filters = (fl ?? { boards: [], years: [] }) as BankFilters;
  const link = (p: number) => "/app/bank?" + new URLSearchParams({ ...(sp as Record<string, string>), page: String(p) }).toString();
  return (
    <main className="space-y-4 px-5 py-4">
      <h1 className="text-2xl font-bold">প্রশ্নব্যাংক</h1>
      <form className="space-y-2 rounded-[var(--radius-card)] border border-line bg-surface p-4 text-sm">
        <input name="q" defaultValue={sp.q} maxLength={100} placeholder="প্রশ্ন, অপশন বা টপিক খুঁজুন" aria-label="খুঁজুন" className={input} />
        <select name="scope" defaultValue={sp.scope ?? ""} aria-label="বিষয়, অধ্যায় বা টপিক" className={input}>
          <option value="">সব বিষয়</option>
          {subjects.map((s) => (
            <optgroup key={s.subject_id} label={s.name_bn}>
              <option value={`subject:${s.subject_id}`}>পুরো {s.name_bn}</option>
              {s.chapters.flatMap((c) => [
                <option key={c.id} value={`chapter:${c.id}`}>অধ্যায় {c.number}: {c.name_bn} ({c.question_count})</option>,
                ...c.topics.map((t) => <option key={t.id} value={`topic:${t.id}`}>  — {t.name_bn} ({t.question_count})</option>),
              ])}
            </optgroup>
          ))}
        </select>
        <div className="grid grid-cols-2 gap-2">
          <select name="state" defaultValue={sp.state ?? "all"} aria-label="অবস্থা" className={input}>
            <option value="all">সব প্রশ্ন</option><option value="unattempted">উত্তর দিইনি</option><option value="incorrect">ভুল করেছি</option><option value="bookmarked">বুকমার্ক</option>
          </select>
          <select name="difficulty" defaultValue={sp.difficulty ?? ""} aria-label="কাঠিন্য" className={input}>
            <option value="">সব কাঠিন্য</option><option value="1">সহজ</option><option value="2">মধ্যম</option><option value="3">কঠিন</option>
          </select>
          {filters.boards.length > 0 && <>
            <select name="board" defaultValue={sp.board ?? ""} aria-label="বোর্ড" className={input}><option value="">সব বোর্ড</option>{filters.boards.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select>
            <select name="year" defaultValue={sp.year ?? ""} aria-label="সাল" className={input}><option value="">সব সাল</option>{filters.years.map((y) => <option key={y} value={y}>{y}</option>)}</select>
          </>}
        </div>
        <button className={btn}>দেখুন</button>
      </form>
      {error ? <p role="alert" className="text-sm text-danger">প্রশ্ন আনা যায়নি।</p> : <p className="text-sm text-muted">{res.total}টি প্রশ্ন</p>}
      {!error && res.total === 0 && <p className="rounded-[var(--radius-card)] border border-line bg-surface p-5 text-sm text-muted">এই ফিল্টারে কোনো প্রকাশিত প্রশ্ন নেই।</p>}
      <ul className="space-y-2">
        {res.items.map((q) => (
          <li key={q.id}>
            <Link href={`/app/bank/${q.id}`} className="block rounded-[var(--radius-card)] border border-line bg-surface p-4 text-sm">
              <p className="text-xs text-muted">{PROVENANCE_LABEL[q.provenance]}{q.board ? ` · ${q.board} ${q.year}` : ""} · অধ্যায় {q.chapter_number}{q.topic ? ` · ${q.topic}` : ""}</p>
              <p className="mt-1 font-medium"><RichText text={q.stem} /></p>
              <p className="mt-1 text-xs text-muted">{[q.image && "চিত্রসহ", q.bookmarked && "বুকমার্ক করা", q.last_correct === false && "শেষবার ভুল", q.last_correct === true && "শেষবার সঠিক"].filter(Boolean).join(" · ")}</p>
            </Link>
          </li>
        ))}
      </ul>
      <div className="flex gap-4 text-sm">
        {page > 1 && <Link href={link(page - 1)} className="underline">আগের পাতা</Link>}
        {page * PAGE < res.total && <Link href={link(page + 1)} className="underline">পরের পাতা</Link>}
      </div>
    </main>
  );
}
