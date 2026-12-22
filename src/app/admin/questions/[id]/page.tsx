import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole, STAFF_ROLES } from "@/lib/auth/session";
import { RichText } from "@/components/RichText";
import { QuestionImage } from "@/components/QuestionImage";
import { PROVENANCE_LABEL } from "@/lib/student/bank";
import { AttachmentUpload } from "@/components/admin/Attachments";
import { QuestionForm } from "@/components/admin/QuestionForm";
import { Flash, btn, btnGhost } from "@/components/admin/Flash";
import { loadQuestionChoices } from "@/lib/admin/questionData";
import { rescoreQuestion, transitionQuestion } from "@/lib/admin/actions";

export const metadata = { title: "প্রশ্ন সম্পাদনা" };
const STATUS: Record<string, string> = {
  draft: "ড্রাফ্ট", editor_check: "এডিটর চেক", academic_review: "একাডেমিক রিভিউ", approved: "অনুমোদিত", published: "প্রকাশিত", archived: "আর্কাইভ",
};
const NEXT: Record<string, { to: string; label: string; primary?: boolean }[]> = {
  draft: [{ to: "editor_check", label: "এডিটর চেকে পাঠান", primary: true }],
  editor_check: [{ to: "academic_review", label: "একাডেমিক রিভিউয়ে পাঠান", primary: true }, { to: "draft", label: "ড্রাফ্টে ফেরত" }],
  academic_review: [{ to: "approved", label: "অনুমোদন করুন", primary: true }, { to: "draft", label: "ড্রাফ্টে ফেরত" }],
  approved: [{ to: "published", label: "প্রকাশ করুন", primary: true }, { to: "draft", label: "ড্রাফ্টে ফেরত" }],
  published: [{ to: "archived", label: "আর্কাইভ করুন" }, { to: "draft", label: "ড্রাফ্টে ফেরত নিন" }],
  archived: [{ to: "draft", label: "ড্রাফ্টে ফেরত নিন" }],
};

export default async function QuestionPage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; ok?: string }>;
}) {
  const { id } = await params; const sp = await searchParams;
  const { supabase, user, roles } = await requireRole([...STAFF_ROLES]);
  const { data, error } = await supabase.rpc("admin_get_question", { _id: id });
  if (error || !data) notFound();
  const q = data.question; const key = data.key;
  const choices = await loadQuestionChoices(supabase);
  const { data: files } = await supabase.from("question_attachments").select("id,path,name").eq("question_id", id).order("created_at");
  const signed = files?.length ? (await supabase.storage.from("source-files").createSignedUrls(files.map((f) => f.path), 600)).data : null;
  const { data: similar } = await supabase.rpc("find_similar_questions", { _stem: q.stem_bn, _exclude: id, _threshold: 0.5 });
  const canEdit = roles.some((r) => ["super_admin", "academic_admin", "question_editor"].includes(r));
  const isAuthor = user.id === q.created_by || user.id === q.updated_by;
  const reviews = (data.reviews ?? []) as { id: number; from_status: string | null; to_status: string; note: string | null; created_at: string }[];
  return (
    <main className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <Link href="/admin/questions" className="text-sm text-muted">← প্রশ্নব্যাংক</Link>
          <h1 className="text-2xl font-bold">প্রশ্ন · {STATUS[q.status]} <span className="text-base font-normal text-muted">(সংস্করণ {q.version})</span></h1>
        </div>
      </div>
      <Flash error={sp.error} ok={sp.ok} />

      <section className="rounded-xl border border-line bg-surface p-4">
        <h2 className="mb-2 font-semibold">কর্মপ্রবাহ</h2>
        <p className="mb-3 text-sm text-muted">
          ড্রাফ্ট → এডিটর চেক → একাডেমিক রিভিউ → অনুমোদিত → প্রকাশিত।
          {isAuthor && " আপনি এই প্রশ্নের লেখক/সম্পাদক, তাই স্বাধীন রিভিউয়ের ধাপগুলো (চেক ও অনুমোদন) অন্য কাউকে করতে হবে।"}
        </p>
        <div className="flex flex-wrap gap-2">
          {NEXT[q.status]?.map((n) => (
            <form key={n.to} action={transitionQuestion} className="flex gap-2">
              <input type="hidden" name="id" value={id} /><input type="hidden" name="to" value={n.to} />
              <input name="note" placeholder="নোট (ঐচ্ছিক)" className="h-11 w-40 rounded-xl border border-line bg-surface px-3 text-sm" />
              <button className={n.primary ? btn : btnGhost}>{n.label}</button>
            </form>
          ))}
        </div>
        {q.provenance === "ai_draft" && <p className="mt-3 text-sm text-danger">এটি এআই-সহায়তায় খসড়া। মানুষ পুনর্মূল্যায়ন করে উৎসের ধরন বদলানো ছাড়া এটি প্রকাশ করা যাবে না।</p>}
      </section>

      <section className="rounded-xl border border-line bg-surface p-4 text-sm">
        <h2 className="font-semibold">সূত্র ফাইল <span className="font-normal text-muted">(শুধু স্টাফ দেখতে পারে)</span></h2>
        {!files?.length ? <p className="text-muted">কোনো ফাইল নেই।</p> : (
          <ul>{files.map((f) => { const url = signed?.find((x) => x.path === f.path)?.signedUrl; return (
            <li key={f.id}>{url ? <a href={url} target="_blank" rel="noopener noreferrer" className="underline">{f.name}</a> : f.name}</li>); })}</ul>)}
        {canEdit && <AttachmentUpload questionId={id} />}
      </section>

      {!!similar?.length && (
        <section className="rounded-xl border border-amber/50 p-4">
          <h2 className="mb-2 font-semibold">সম্ভাব্য ডুপ্লিকেট</h2>
          <ul className="space-y-1 text-sm">{similar.map((s: { id: string; stem_bn: string; similarity: number }) => (
            <li key={s.id}><Link className="underline" href={`/admin/questions/${s.id}`}>{s.stem_bn.slice(0, 120)}</Link> <span className="text-muted">({Math.round(s.similarity * 100)}% মিল)</span></li>))}</ul>
        </section>
      )}

      {canEdit ? (
        <QuestionForm {...choices} initial={{
          id, chapter_id: q.chapter_id, topic_id: q.topic_id, stem_bn: q.stem_bn, stem_image_path: q.stem_image_path, difficulty: q.difficulty, provenance: q.provenance,
          source_board_id: q.source_board_id, source_year: q.source_year, source_note: q.source_note,
          options: (data.options as { text_bn: string }[]).map((o) => o.text_bn), correct_label: key?.correct_label,
          explanation_bn: key?.explanation_bn, rationales: key?.rationales ?? {},
        }} />
      ) : (
        <section className="rounded-xl border border-line bg-surface p-4 text-sm">
          <p className="mb-3 text-muted">আপনার ভূমিকায় সম্পাদনার অনুমতি নেই। অনুমোদনের আগে নিচের প্রশ্ন, উত্তর ও ব্যাখ্যা যাচাই করুন।</p>
          <p className="font-medium"><RichText text={q.stem_bn} /></p>
          <QuestionImage path={q.stem_image_path} />
          <ol className="mt-2 space-y-1">{(data.options as { label: number; text_bn: string }[]).map((o) => (
            <li key={o.label} className={o.label === key?.correct_label ? "font-semibold text-teal" : ""}>{o.label}. <RichText text={o.text_bn} />{o.label === key?.correct_label && " ✔ সঠিক"}
              {key?.rationales?.[String(o.label)] && <span className="block text-xs font-normal text-muted"><RichText text={key.rationales[String(o.label)]} /></span>}</li>))}</ol>
          {key?.explanation_bn && <p className="mt-2">ব্যাখ্যা: <RichText text={key.explanation_bn} /></p>}
          <p className="mt-2 text-muted">উৎসের ধরন: {PROVENANCE_LABEL[q.provenance]}{q.source_year ? ` · ${choices.boards.find((x) => x.id === q.source_board_id)?.name ?? ""} ${q.source_year}` : ""}{q.source_note ? ` · ${q.source_note}` : ""}</p>
        </section>
      )}

      {q.status === "published" && roles.some((r) => ["super_admin", "academic_admin"].includes(r)) && (
        <section className="rounded-xl border border-line bg-surface p-4 text-sm">
          <h2 className="font-semibold">পুনর্মূল্যায়ন</h2>
          <p className="mt-1 text-muted">ভুল উত্তর-চাবি ঠিক করে প্রকাশের পর আগের অনুশীলন ও পরীক্ষার ফল নতুন করে হিসাব করে। বিকল্পের ক্রম বা লেখা বদলে থাকলে চালাবেন না।</p>
          <form action={rescoreQuestion} className="mt-2 flex flex-wrap items-center gap-3">
            <input type="hidden" name="id" value={id} />
            <label className="flex items-center gap-1"><input type="checkbox" name="confirm" value="yes" required /> বিকল্প বদলায়নি</label>
            <button className={btnGhost}>ফল আবার হিসাব করুন</button>
          </form>
        </section>
      )}

      <section>
        <h2 className="mb-2 font-semibold">রিভিউ ইতিহাস</h2>
        <ul className="space-y-1 text-sm text-muted">
          {reviews.length ? reviews.map((r) => (
            <li key={r.id}>{new Date(r.created_at).toLocaleString("bn-BD")} · {r.from_status ? STATUS[r.from_status] : "নতুন"} → {STATUS[r.to_status]}{r.note ? ` · ${r.note}` : ""}</li>
          )) : <li>এখনো কোনো ধাপ পরিবর্তন হয়নি।</li>}
        </ul>
        <p className="mt-2 text-xs text-muted">মোট {data.versions}টি সংরক্ষিত সংস্করণ।</p>
      </section>
    </main>
  );
}
