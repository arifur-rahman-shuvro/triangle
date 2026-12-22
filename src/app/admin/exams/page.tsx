import { requireRole } from "@/lib/auth/session";
import { toDhakaInput } from "@/lib/time";
import { saveBlueprint, setBlueprintStatus, setExamSchedule } from "@/lib/exam/actions";
import { Flash, input, btn, btnGhost } from "@/components/admin/Flash";

export const metadata = { title: "মক পরীক্ষা" };
type BP = { id: string; title: string; track: string; status: string; duration_min: number; negative_fraction: number; marks_per_question: number; total_questions: number; opens_at: string | null; closes_at: string | null; results_at: string | null; rules: { chapter: string; count: number; available: number }[] };
const ST: Record<string, string> = { draft: "ড্রাফ্ট", published: "প্রকাশিত", archived: "আর্কাইভ" };

export default async function ExamsAdmin({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string }> }) {
  const sp = await searchParams;
  const { supabase } = await requireRole(["super_admin", "academic_admin", "exam_manager"]);
  const [{ data }, { data: chapters }] = await Promise.all([
    supabase.rpc("admin_list_blueprints"),
    supabase.from("chapters").select("id,number,name_bn,subjects(name_bn),syllabus_versions!inner(track,label,status)").eq("syllabus_versions.status", "published").order("number"),
  ]);
  const list = (data ?? []) as BP[];
  type Ch = { id: string; number: number; name_bn: string; subjects: { name_bn: string } | null; syllabus_versions: { track: string } | null };
  const chs = (chapters ?? []) as unknown as Ch[];
  return (
    <main className="space-y-8">
      <h1 className="text-2xl font-bold">মক পরীক্ষা ম্যানেজার</h1>
      <Flash error={sp.error} ok={sp.ok} />
      <section className="space-y-3">
        {list.length === 0 && <p className="text-sm text-muted">কোনো পরীক্ষা নেই। নিচে খসড়া বানান।</p>}
        {list.map((b) => (
          <article key={b.id} className="space-y-2 rounded-[var(--radius-card)] border border-line bg-surface p-4 text-sm">
            <p className="font-semibold">{b.title} <span className="text-muted">· {b.track.toUpperCase()} · {ST[b.status]}</span></p>
            <p>{b.total_questions}টি প্রশ্ন · {b.duration_min} মিনিট · নেগেটিভ: {b.negative_fraction > 0 ? `${b.negative_fraction} × নম্বর` : "বন্ধ"}</p>
            <ul className="text-muted">{b.rules.map((r) => <li key={r.chapter}>{r.chapter}: {r.count}টি (প্রকাশিত আছে {r.available}টি){r.available < r.count && <span className="text-danger"> — অপর্যাপ্ত</span>}</li>)}</ul>
            <form action={setBlueprintStatus} className="flex gap-2">
              <input type="hidden" name="id" value={b.id} />
              {b.status === "draft" && <button name="to" value="published" className={btn}>প্রকাশ করুন</button>}
              {b.status !== "archived" && <button name="to" value="archived" className={btnGhost}>আর্কাইভ</button>}
            </form>
            {b.status !== "archived" && (
              <details>
                <summary className="cursor-pointer py-2 font-medium">সময়সূচি ও ফল প্রকাশ (ঢাকা সময়)</summary>
                <form action={setExamSchedule} className="grid gap-2 sm:grid-cols-3">
                  <input type="hidden" name="id" value={b.id} />
                  {([["opens_at", "শুরু", b.opens_at], ["closes_at", "বন্ধ", b.closes_at], ["results_at", "ফল প্রকাশ", b.results_at]] as const).map(([n, l, v]) => (
                    <label key={n}>{l}<input type="datetime-local" name={n} defaultValue={toDhakaInput(v)} className={`${input} mt-1`} /></label>))}
                  <p className="text-muted sm:col-span-3">খালি রাখলে সীমা নেই। “বন্ধ” বা “ফল প্রকাশ” সময় দিলে শিক্ষার্থী একবারই দিতে পারবে। ফল লুকানো থাকলেও একই প্রশ্ন অনুশীলন/প্রশ্নব্যাংকে থাকলে সেখানে উত্তর দেখা যায়।</p>
                  <button className={btnGhost}>সময়সূচি সংরক্ষণ</button>
                </form>
              </details>
            )}
          </article>
        ))}
      </section>
      <section>
        <h2 className="mb-3 text-lg font-semibold">নতুন পরীক্ষার খসড়া</h2>
        {chs.length === 0 ? <p className="text-sm text-muted">আগে একটি সিলেবাস সংস্করণ প্রকাশ করে অধ্যায় ও প্রশ্ন যোগ করুন।</p> : (
          <form action={saveBlueprint} className="space-y-3 rounded-[var(--radius-card)] border border-line bg-surface p-4 text-sm">
            <label className="block">শিরোনাম<input name="title" required className={`${input} mt-1`} /></label>
            <div className="grid grid-cols-2 gap-3">
              <label>স্তর<select name="track" className={`${input} mt-1`}><option value="ssc">SSC</option><option value="hsc">HSC</option></select></label>
              <label>সময় (মিনিট)<input name="duration_min" type="number" min={5} max={300} defaultValue={30} className={`${input} mt-1`} /></label>
              <label>প্রতি প্রশ্নের নম্বর<input name="marks_per_question" type="number" step="0.25" min={0.25} defaultValue={1} className={`${input} mt-1`} /></label>
              <label>নেগেটিভ মার্কিং<select name="negative_fraction" defaultValue="0" className={`${input} mt-1`}>
                <option value="0">বন্ধ (ডিফল্ট)</option><option value="0.25">ভুলে ¼ নম্বর কাটা</option><option value="0.5">ভুলে ½ নম্বর কাটা</option><option value="1">ভুলে পুরো নম্বর কাটা</option></select></label>
            </div>
            <label className="block">বিবরণ (ঐচ্ছিক)<textarea name="description" rows={2} maxLength={600} className="mt-1 w-full rounded-xl border border-line bg-surface p-2" /></label>
            <fieldset><legend className="font-medium">অধ্যায় অনুযায়ী প্রশ্ন সংখ্যা (০ = বাদ)</legend>
              <ul className="mt-2 space-y-1">{chs.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-2"><span>{c.syllabus_versions?.track.toUpperCase()} · {c.subjects?.name_bn} · অধ্যায় {c.number}: {c.name_bn}</span>
                  <input name={`count_${c.id}`} type="number" min={0} max={100} defaultValue={0} className="h-10 w-20 rounded-lg border border-line bg-surface px-2" aria-label={`${c.name_bn} প্রশ্ন সংখ্যা`} /></li>))}</ul></fieldset>
            <button className={btn}>খসড়া সংরক্ষণ</button>
          </form>
        )}
      </section>
    </main>
  );
}
