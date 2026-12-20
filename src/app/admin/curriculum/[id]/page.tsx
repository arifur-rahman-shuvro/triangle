import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth/session";
import { Flash, input, btn, btnGhost } from "@/components/admin/Flash";
import { addChapter, addTopic, cloneVersion, publishVersion, setVerified } from "@/lib/admin/actions";

export const metadata = { title: "সিলেবাস সংস্করণ" };

export default async function VersionPage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; ok?: string }>;
}) {
  const { id } = await params; const sp = await searchParams;
  const { supabase } = await requireRole(["super_admin", "academic_admin"]);
  const { data: v } = await supabase.from("syllabus_versions").select("*").eq("id", id).maybeSingle();
  if (!v) notFound();
  const [chapters, topics, subjects, papers] = await Promise.all([
    supabase.from("chapters").select("id,subject_id,paper_id,number,name_bn").eq("syllabus_version_id", id).order("subject_id").order("number"),
    supabase.from("topics").select("id,chapter_id,name_bn,chapters!inner(syllabus_version_id)").eq("chapters.syllabus_version_id", id).order("sort"),
    supabase.from("subjects").select("id,name_bn").eq("track", v.track).order("name_bn"),
    supabase.from("papers").select("id,subject_id,name_bn"),
  ]);
  const draft = v.status === "draft";
  const subjectName = (sid: string) => subjects.data?.find((s) => s.id === sid)?.name_bn ?? "—";
  const paperName = (pid: string | null) => papers.data?.find((p) => p.id === pid)?.name_bn;
  return (
    <main className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">{v.track.toUpperCase()} · {v.label}</h1>
        <p className="text-sm text-muted">
          শিক্ষাবর্ষ {v.academic_year} · {v.status === "draft" ? "ড্রাফ্ট" : v.status === "published" ? "প্রকাশিত" : "আর্কাইভ"} ·{" "}
          {v.verified ? "অফিসিয়াল সূত্রের সাথে যাচাইকৃত" : "অযাচাইকৃত — শিক্ষার্থীরা এটি দেখতে পারবে, তাই প্রকাশের আগে যাচাই করুন"}
        </p>
        {v.source_url && <a className="text-sm text-brand underline" href={v.source_url} rel="noopener noreferrer" target="_blank">{v.source_title || v.source_url}</a>}
      </div>
      <Flash error={sp.error} ok={sp.ok} />
      <div className="flex flex-wrap gap-2">
        <form action={setVerified}><input type="hidden" name="id" value={id} /><input type="hidden" name="verified" value={String(!v.verified)} />
          <button className={btnGhost}>{v.verified ? "যাচাই চিহ্ন সরান" : "যাচাইকৃত চিহ্নিত করুন"}</button></form>
        {draft && <form action={publishVersion}><input type="hidden" name="id" value={id} /><button className={btn}>প্রকাশ করুন</button></form>}
      </div>
      <form action={cloneVersion} className="flex flex-wrap gap-2 rounded-xl border border-line bg-surface p-3">
        <input type="hidden" name="id" value={id} />
        <input name="label" placeholder="নতুন সংস্করণের নাম" className={`${input} max-w-xs`} required />
        <input name="year" type="number" placeholder="শিক্ষাবর্ষ" defaultValue={v.academic_year ?? undefined} className={`${input} w-32`} required />
        <button className={btnGhost}>এটি ক্লোন করে নতুন ড্রাফ্ট করুন</button>
      </form>

      {draft ? (
        <form action={addChapter} className="grid gap-2 rounded-xl border border-line bg-surface p-4 md:grid-cols-5">
          <input type="hidden" name="syllabus_version_id" value={id} />
          <select name="subject_id" className={input} required>{subjects.data?.map((s) => <option key={s.id} value={s.id}>{s.name_bn}</option>)}</select>
          <select name="paper_id" className={input}><option value="">পত্র নেই</option>
            {papers.data?.map((p) => <option key={p.id} value={p.id}>{subjectName(p.subject_id)} · {p.name_bn}</option>)}</select>
          <input name="number" type="number" min={1} placeholder="অধ্যায় নং" className={input} required />
          <input name="name_bn" placeholder="অধ্যায়ের নাম" className={input} required />
          <button className={btn}>অধ্যায় যোগ</button>
        </form>
      ) : <p className="text-sm text-muted">এই সংস্করণ লক করা আছে। পরিবর্তনের জন্য ক্লোন করুন।</p>}

      <ul className="space-y-3">
        {chapters.data?.length ? chapters.data.map((c) => (
          <li key={c.id} className="rounded-xl border border-line bg-surface p-4">
            <p className="font-medium">{subjectName(c.subject_id)}{paperName(c.paper_id) ? ` · ${paperName(c.paper_id)}` : ""} — অধ্যায় {c.number}: {c.name_bn}</p>
            <ul className="mt-2 list-disc pl-6 text-sm text-muted">
              {topics.data?.filter((t) => t.chapter_id === c.id).map((t) => <li key={t.id}>{t.name_bn}</li>)}
            </ul>
            {draft && (
              <form action={addTopic} className="mt-3 flex gap-2">
                <input type="hidden" name="version_id" value={id} /><input type="hidden" name="chapter_id" value={c.id} />
                <input name="name_bn" placeholder="নতুন টপিক" className={input} required /><button className={btnGhost}>টপিক যোগ</button>
              </form>
            )}
          </li>
        )) : <li className="rounded-xl border border-dashed border-line p-6 text-sm text-muted">এখনো কোনো অধ্যায় নেই। উপরের ফর্ম থেকে যোগ করুন; অন্তত একটি অধ্যায় ছাড়া প্রকাশ করা যায় না।</li>}
      </ul>
    </main>
  );
}
