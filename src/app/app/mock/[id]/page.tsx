import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { requireStudent } from "@/lib/auth/session";
import { RichText } from "@/components/RichText";
import { QuestionImage } from "@/components/QuestionImage";
import { dhaka } from "@/lib/time";
import { ExamRunner, type ExamData } from "./ExamRunner";

const EXAM_BUSY = "/app/mock?error=" + encodeURIComponent("পরীক্ষা চলাকালে অনুশীলন বা আগের উত্তর দেখা যায় না। আগে পরীক্ষাটি শেষ করুন।");
export const metadata = { title: "মক টেস্ট" };
const LABEL = ["", "ক", "খ", "গ", "ঘ", "ঙ", "চ"];

export default async function ExamPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase } = await requireStudent();
  const { data, error } = await supabase.rpc("get_exam_attempt", { _id: id });
  if (error?.message === "exam_in_progress") redirect(EXAM_BUSY);
  if (error || !data) notFound();
  const d = data as ExamData;
  if (d.attempt.status === "in_progress") return <ExamRunner id={id} data={d} />;
  const a = d.attempt;
  if (a.pending) return (
    <main className="space-y-4 px-5 py-4">
      <h1 className="text-2xl font-bold">{a.title}</h1>
      <p className="rounded-xl bg-surface-2 p-4 text-sm">উত্তর জমা হয়েছে। ফল ও সঠিক উত্তর দেখা যাবে {a.results_at && dhaka(a.results_at)}-এ।</p>
      <Link href="/app/mock" className="inline-flex h-11 items-center rounded-xl bg-brand px-4 text-sm font-semibold text-brand-ink">সব পরীক্ষা</Link>
    </main>
  );
  return (
    <main className="space-y-5 px-5 py-4">
      <h1 className="text-2xl font-bold">{a.title} — ফলাফল</h1>
      {a.status === "expired" && <p className="rounded-xl bg-surface-2 p-3 text-sm">সময় শেষ হওয়ায় পরীক্ষা স্বয়ংক্রিয়ভাবে জমা হয়েছে; শেষ সংরক্ষিত উত্তরগুলো গণনা হয়েছে।</p>}
      <section className="grid grid-cols-2 gap-3 text-center sm:grid-cols-4">
        {[["নম্বর", `${a.score}/${a.max_score}`], ["সঠিক", a.correct], ["ভুল", a.wrong], ["উত্তর দেননি", a.skipped]].map(([l, v]) => (
          <div key={String(l)} className="rounded-[var(--radius-card)] border border-line bg-surface p-3"><p className="text-xl font-bold">{v}</p><p className="text-xs text-muted">{l}</p></div>
        ))}
      </section>
      <p className="text-sm text-muted">{a.negative_fraction > 0 ? `নেগেটিভ মার্কিং ছিল: ভুল উত্তরে ${a.negative_fraction * a.marks_per_question} নম্বর কাটা হয়েছে।` : "এই পরীক্ষায় নেগেটিভ মার্কিং ছিল না।"} মাত্র একটি পরীক্ষার ফল থেকে দক্ষতার সিদ্ধান্ত নেওয়া ঠিক নয়।</p>
      <Link href="/app/mock" className="inline-flex h-11 items-center rounded-xl bg-brand px-4 text-sm font-semibold text-brand-ink">সব পরীক্ষা</Link>
      <section className="space-y-3">
        <h2 className="font-semibold">প্রশ্ন ধরে পর্যালোচনা</h2>
        {d.questions.map((q, n) => {
          const sel = d.answers[q.id]?.selected ?? null;
          return (
            <article key={q.id} className="rounded-[var(--radius-card)] border border-line bg-surface p-4 text-sm">
              <p className="font-medium">{n + 1}. <RichText text={q.stem_bn} /></p>
              <QuestionImage path={q.stem_image_path} />
              <p className="mt-2">আপনার উত্তর: <b>{sel ? LABEL[sel] : "দেননি"}</b> · সঠিক: <b>{LABEL[q.correct_label ?? 0]}</b>{" "}
                <span className={sel === q.correct_label ? "text-teal" : "text-danger"}>{sel === q.correct_label ? "✔" : sel ? "✘" : "—"}</span></p>
              {q.explanation && <p className="mt-1 text-muted"><RichText text={q.explanation} /></p>}
            </article>
          );
        })}
      </section>
    </main>
  );
}
