import Link from "next/link";
import { requireRole } from "@/lib/auth/session";
import { Flash, input, btn } from "@/components/admin/Flash";
import { createBoard, createSubject, createPaper, createVersion, createGroup, linkSubjectGroup } from "@/lib/admin/actions";

export const metadata = { title: "কারিকুলাম" };
const STATUS: Record<string, string> = { draft: "ড্রাফ্ট", published: "প্রকাশিত", archived: "আর্কাইভ" };

export default async function CurriculumPage({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string }> }) {
  const { supabase } = await requireRole(["super_admin", "academic_admin"]);
  const sp = await searchParams;
  const [versions, boards, subjects, groups, links] = await Promise.all([
    supabase.from("syllabus_versions").select("id,track,label,academic_year,status,verified").order("created_at", { ascending: false }),
    supabase.from("boards").select("id,name_bn").order("name_bn"),
    supabase.from("subjects").select("id,track,name_bn").order("track").order("name_bn"),
    supabase.from("edu_groups").select("id,track,name_bn").order("track").order("name_bn"),
    supabase.from("subject_groups").select("subject_id,group_id"),
  ]);
  return (
    <main className="space-y-8">
      <h1 className="text-2xl font-bold">কারিকুলাম ম্যানেজার</h1>
      <Flash error={sp.error} ok={sp.ok} />
      <p className="rounded-xl bg-surface-2 p-4 text-sm text-muted">
        কোনো সিলেবাস, অধ্যায় বা পরীক্ষার কাঠামো আগে থেকে ভরা নেই। এনসিটিবি/বোর্ডের অফিসিয়াল সূত্র দেখে নিজে যোগ করুন এবং
        যাচাই শেষে সংস্করণটি “যাচাইকৃত” চিহ্নিত করুন। প্রকাশিত সংস্করণ বদলানো যায় না; বদলাতে হলে নতুন ড্রাফ্ট ক্লোন করুন।
      </p>

      <section>
        <h2 className="mb-3 text-lg font-semibold">সিলেবাস সংস্করণ</h2>
        <ul className="mb-4 divide-y divide-line rounded-xl border border-line bg-surface">
          {versions.data?.length ? versions.data.map((v) => (
            <li key={v.id}>
              <Link href={`/admin/curriculum/${v.id}`} className="flex items-center justify-between px-4 py-3">
                <span>{v.track.toUpperCase()} · {v.label} · {v.academic_year}</span>
                <span className="text-sm text-muted">{STATUS[v.status]}{v.verified ? " · যাচাইকৃত" : " · অযাচাইকৃত"}</span>
              </Link>
            </li>
          )) : <li className="px-4 py-6 text-sm text-muted">এখনো কোনো সংস্করণ নেই। নিচে প্রথমটি তৈরি করুন।</li>}
        </ul>
        <form action={createVersion} className="grid gap-3 rounded-xl border border-line bg-surface p-4 md:grid-cols-5">
          <select name="track" className={input}><option value="ssc">SSC</option><option value="hsc">HSC</option></select>
          <input name="label" placeholder="নাম (যেমন: ২০২৭ পরীক্ষার সিলেবাস)" className={`${input} md:col-span-2`} required />
          <input name="academic_year" type="number" placeholder="শিক্ষাবর্ষ" className={input} required />
          <input name="source_title" placeholder="অফিসিয়াল সূত্রের নাম (ঐচ্ছিক)" className={`${input} md:col-span-2`} />
          <input name="source_url" placeholder="সূত্রের লিংক (ঐচ্ছিক)" className={`${input} md:col-span-2`} />
          <button className={btn}>ড্রাফ্ট তৈরি</button>
        </form>
      </section>

      <section className="grid gap-6 md:grid-cols-2">
        <div>
          <h2 className="mb-3 text-lg font-semibold">বোর্ড</h2>
          <p className="mb-2 text-sm text-muted">{boards.data?.map((b) => b.name_bn).join(", ") || "কোনো বোর্ড নেই"}</p>
          <form action={createBoard} className="flex gap-2">
            <input name="name_bn" placeholder="বোর্ডের নাম" className={input} required /><button className={btn}>যোগ</button>
          </form>
        </div>
        <div>
          <h2 className="mb-3 text-lg font-semibold">বিষয়</h2>
          <ul className="mb-2 text-sm text-muted">{subjects.data?.map((s) => <li key={s.id}>{s.track.toUpperCase()} · {s.name_bn}</li>)}
            {!subjects.data?.length && <li>কোনো বিষয় নেই</li>}</ul>
          <form action={createSubject} className="flex gap-2">
            <select name="track" className={`${input} w-24`}><option value="ssc">SSC</option><option value="hsc">HSC</option></select>
            <input name="name_bn" placeholder="বিষয়ের নাম" className={input} required /><button className={btn}>যোগ</button>
          </form>
          {!!subjects.data?.length && (
            <form action={createPaper} className="mt-3 flex gap-2">
              <select name="subject_id" className={input}>{subjects.data.map((s) => <option key={s.id} value={s.id}>{s.track.toUpperCase()} · {s.name_bn}</option>)}</select>
              <input name="name_bn" placeholder="পত্র (যেমন: ১ম পত্র)" className={input} required /><button className={btn}>পত্র যোগ</button>
            </form>
          )}
        </div>
      </section>

      <section>
        <h2 className="mb-3 text-lg font-semibold">গ্রুপ</h2>
        <ul className="mb-2 text-sm text-muted">{groups.data?.map((g) => (
          <li key={g.id}>{g.track.toUpperCase()} · {g.name_bn}: {links.data?.filter((l) => l.group_id === g.id).map((l) => subjects.data?.find((s) => s.id === l.subject_id)?.name_bn).filter(Boolean).join(", ") || "কোনো বিষয় নেই"}</li>))}</ul>
        <form action={createGroup} className="flex max-w-md gap-2">
          <select name="track" className={`${input} w-24`}><option value="ssc">SSC</option><option value="hsc">HSC</option></select>
          <input name="name_bn" placeholder="গ্রুপের নাম" className={input} required /><button className={btn}>যোগ</button>
        </form>
        {!!groups.data?.length && !!subjects.data?.length && (
          <form action={linkSubjectGroup} className="mt-3 flex max-w-md gap-2">
            <select name="subject_id" aria-label="বিষয়" className={input}>{subjects.data.map((s) => <option key={s.id} value={s.id}>{s.track.toUpperCase()} · {s.name_bn}</option>)}</select>
            <select name="group_id" aria-label="গ্রুপ" className={input}>{groups.data.map((g) => <option key={g.id} value={g.id}>{g.track.toUpperCase()} · {g.name_bn}</option>)}</select>
            <button className={btn}>যুক্ত করুন</button>
          </form>
        )}
      </section>
    </main>
  );
}
