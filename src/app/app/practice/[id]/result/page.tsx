import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireStudent } from "@/lib/auth/session";
import { createChallenge } from "@/lib/student/actions";
import { MistakeReason } from "@/components/MistakeReason";
import { RichText } from "@/components/RichText";
import { QuestionImage } from "@/components/QuestionImage";

const EXAM_BUSY = "/app/mock?error=" + encodeURIComponent("পরীক্ষা চলাকালে অনুশীলন বা আগের উত্তর দেখা যায় না। আগে পরীক্ষাটি শেষ করুন।");
export const metadata = { title: "সেশনের ফলাফল" };
const LABEL = ["", "ক", "খ", "গ", "ঘ", "ঙ", "চ"];
type Item = { question_id: string; stem_bn: string; stem_image_path?: string | null; options: { label: number; text_bn: string }[]; selected: number | null; is_correct: boolean | null; correct_label: number; explanation: string | null; rationales: Record<string, string> };
type Result = { total: number; answered: number; correct: number; skipped?: number; accuracy?: number | null; items: Item[] };
const MIN_SAMPLE = 5;

export default async function ResultPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase } = await requireStudent();
  const { data, error } = await supabase.rpc("complete_practice_session", { _id: id });
  if (error?.message === "exam_in_progress") redirect(EXAM_BUSY);
  if (error || !data) redirect("/app/practice");
  const r = data as Result;
  const wrong = r.answered - r.correct;
  const [{ data: conf }, { data: why }] = await Promise.all([
    supabase.from("answer_confidence").select("question_id,sure").eq("session_id", id),
    supabase.from("mistake_reasons").select("question_id,reason").in("question_id", r.items.map((i) => i.question_id)),
  ]);
  const guessed = new Set(conf?.filter((c) => !c.sure).map((c) => c.question_id));
  const sureWrong = r.items.filter((i) => i.is_correct === false && !guessed.has(i.question_id)).length;
  const luckyRight = r.items.filter((i) => i.is_correct && guessed.has(i.question_id)).length;
  return (
    <main className="space-y-5 px-5 py-4">
      <h1 className="text-2xl font-bold">সেশনের ফলাফল</h1>
      <section className="grid grid-cols-3 gap-3 text-center">
        {[["উত্তর দিয়েছেন", `${r.answered}/${r.total}`], ["সঠিক", r.correct], ["ভুল", wrong]].map(([l, v]) => (
          <div key={String(l)} className="rounded-[var(--radius-card)] border border-line bg-surface p-3">
            <p className="text-xl font-bold">{v}</p><p className="text-xs text-muted">{l}</p>
          </div>
        ))}
      </section>
      <p className="text-sm text-muted">
        {r.answered >= MIN_SAMPLE
          ? `এই সেশনে শুদ্ধতা ${Math.round((r.correct / r.answered) * 100)}% (পরিমাপকৃত, ${r.answered}টি উত্তরের ভিত্তিতে)।`
          : `শুদ্ধতার শতকরা হার দেখাতে অন্তত ${MIN_SAMPLE}টি উত্তর দরকার; কম উত্তরে সংখ্যাটি বিভ্রান্তিকর হয়।`}
      </p>
      <div className="flex gap-2">
        <Link href="/app/practice" className="flex h-11 items-center rounded-xl bg-brand px-4 text-sm font-semibold text-brand-ink">আবার অনুশীলন</Link>
        {wrong > 0 && <Link href="/app/practice" className="flex h-11 items-center rounded-xl border border-line px-4 text-sm">ভুলগুলো ঝালাই (অনুশীলনে “ভুল করা প্রশ্ন”)</Link>}
      </div>
      {guessed.size > 0 && <p className="rounded-xl bg-surface-2 p-3 text-sm">নিশ্চিত ভেবেও ভুল: <b>{sureWrong}টি</b> (এগুলো আগে দেখুন) · আন্দাজে সঠিক: <b>{luckyRight}টি</b></p>}
      <div className="flex flex-wrap gap-2 text-sm">
        {r.total >= 5 && <form action={createChallenge.bind(null, id)}><button className="h-11 rounded-xl border border-line px-4">বন্ধুকে চ্যালেঞ্জ করুন</button></form>}
        <Link href={`/app/sheet?session=${id}`} className="flex h-11 items-center rounded-xl border border-line px-4">প্রিন্ট পত্র</Link>
      </div>
      <section className="space-y-3">
        <h2 className="font-semibold">প্রশ্ন ধরে পর্যালোচনা</h2>
        {r.items.map((it, n) => (
          <article key={it.question_id} className="rounded-[var(--radius-card)] border border-line bg-surface p-4 text-sm">
            <p className="font-medium">{n + 1}. <RichText text={it.stem_bn} /></p>
            <QuestionImage path={it.stem_image_path} />
            <p className="mt-2">
              আপনার উত্তর: <b>{it.selected ? LABEL[it.selected] : "দেননি"}</b> · সঠিক: <b>{LABEL[it.correct_label]}</b>{" "}
              <span className={it.is_correct ? "text-teal" : "text-danger"}>{it.is_correct ? "✔" : it.selected ? "✘" : "—"}</span>
            </p>
            {it.explanation && <p className="mt-1 text-muted"><RichText text={it.explanation} /></p>}
            {guessed.has(it.question_id) && <p className="mt-1 text-xs text-muted">আন্দাজে দেওয়া</p>}
            {it.is_correct === false && <MistakeReason question={it.question_id} initial={why?.find((w) => w.question_id === it.question_id)?.reason} />}
          </article>
        ))}
      </section>
    </main>
  );
}
