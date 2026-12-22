import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireStudent } from "@/lib/auth/session";
import { RichText } from "@/components/RichText";
import { QuestionImage } from "@/components/QuestionImage";
import { PROVENANCE_LABEL, type BankResult } from "@/lib/student/bank";
import { Answerer } from "./Answerer";

export const metadata = { title: "প্রশ্ন" };

export default async function BankQuestion({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase } = await requireStudent();
  const { data, error } = await supabase.rpc("browse_questions", { _id: id, _limit: 1 });
  if (error?.message === "exam_in_progress") redirect("/app/mock?error=" + encodeURIComponent("পরীক্ষা চলাকালে প্রশ্নব্যাংক বন্ধ থাকে।"));
  const q = (data as BankResult | null)?.items[0];
  if (!q) notFound();
  return (
    <main className="space-y-4 px-5 py-4">
      <Link href="/app/bank" className="text-sm text-muted">← প্রশ্নব্যাংক</Link>
      <section className="rounded-[var(--radius-card)] border border-line bg-surface p-4">
        <p className="text-xs text-muted">{PROVENANCE_LABEL[q.provenance]}{q.board ? ` · ${q.board} ${q.year}` : ""}</p>
        <p className="text-xs text-muted">অধ্যায় {q.chapter_number}: {q.chapter}{q.topic ? ` · ${q.topic}` : ""}</p>
        {q.source_note && <p className="text-xs text-muted">সূত্র: {q.source_note}</p>}
        <h1 className="mt-2 text-lg font-semibold leading-relaxed"><RichText text={q.stem} /></h1>
        <QuestionImage path={q.image} />
        <Answerer id={q.id} options={q.options} bookmarked={q.bookmarked} />
      </section>
    </main>
  );
}
