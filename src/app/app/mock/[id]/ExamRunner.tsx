"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { RichText } from "@/components/RichText";
import { QuestionImage } from "@/components/QuestionImage";
import { saveExamAnswer, submitExam } from "@/lib/exam/actions";

type Q = { id: string; stem_bn: string; stem_image_path?: string | null; options: { label: number; text_bn: string }[]; correct_label?: number; explanation?: string | null };
export type ExamData = {
  attempt: { id: string; status: string; title: string; total: number; seconds_left: number; negative_fraction: number; marks_per_question: number; pending?: boolean; results_at?: string | null; score: number; max_score: number; correct: number; wrong: number; skipped: number };
  questions: Q[]; answers: Record<string, { selected: number | null; marked: boolean }>;
};
const LABEL = ["", "ক", "খ", "গ", "ঘ", "ঙ", "চ"];
const clock = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
const nowMs = () => Date.now();

export function ExamRunner({ id, data }: { id: string; data: ExamData }) {
  const [i, setI] = useState(0);
  const [ans, setAns] = useState(data.answers);
  const [unsaved, setUnsaved] = useState<Set<string>>(new Set());
  const [left, setLeft] = useState(data.attempt.seconds_left);
  const [note, setNote] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [pending, start] = useTransition();
  const endAt = useRef(0);
  const timedOut = useRef(false);
  const retry = useRef<() => void>(() => {});
  const submitForm = useRef<HTMLFormElement>(null);
  const q = data.questions[i];
  const cur = ans[q.id] ?? { selected: null, marked: false };

  // Display clock only; the server deadline is authoritative. Re-synced on every autosave.
  useEffect(() => { endAt.current = nowMs() + data.attempt.seconds_left * 1000; }, [data.attempt.seconds_left]);
  useEffect(() => {
    const t = setInterval(() => {
      const s = Math.max(0, Math.round((endAt.current - nowMs()) / 1000));
      setLeft(s);
      if (s === 0 && !timedOut.current) { timedOut.current = true; submitForm.current?.requestSubmit(); }
    }, 1000);
    return () => clearInterval(t);
  }, []);

  const save = (qid: string, selected: number | null, marked: boolean) => {
    setAns((p) => ({ ...p, [qid]: { selected, marked } }));
    start(async () => {
      const r = await saveExamAnswer(id, qid, selected, marked);
      if (r.error) {
        if (r.error === "time_up" || r.error === "attempt_closed") { submitForm.current?.requestSubmit(); return; }
        setUnsaved((p) => new Set(p).add(qid)); setNote("সংরক্ষণ হয়নি — ইন্টারনেট দেখুন। আবার চেষ্টা হবে।");
      } else {
        endAt.current = nowMs() + (r.secondsLeft ?? 0) * 1000;
        setUnsaved((p) => { const n = new Set(p); n.delete(qid); return n; }); setNote(null);
      }
    });
  };
  // Retry unsaved answers on a fixed interval (the per-second clock re-render must not reset it).
  useEffect(() => { retry.current = () => { for (const qid of unsaved) { const a = ans[qid]; if (a) save(qid, a.selected, a.marked); } }; });
  useEffect(() => { const t = setInterval(() => retry.current(), 5000); return () => clearInterval(t); }, []);

  const answered = data.questions.filter((x) => ans[x.id]?.selected != null).length;
  const low = left <= 60;
  return (
    <main className="space-y-4 px-5 py-4">
      <header className="sticky top-0 z-10 flex items-center justify-between bg-canvas py-2">
        <span className="text-sm font-semibold">প্রশ্ন {i + 1}/{data.attempt.total}</span>
        <span role="timer" aria-label="বাকি সময়" className={`rounded-lg px-3 py-1 font-mono text-lg font-bold ${low ? "bg-danger/10 text-danger" : "bg-surface-2"}`}>{clock(left)}</span>
      </header>
      <nav aria-label="প্রশ্ন প্যালেট" className="flex flex-wrap gap-1.5">
        {data.questions.map((x, n) => {
          const a = ans[x.id];
          return <button key={x.id} onClick={() => setI(n)} aria-current={n === i}
            aria-label={`প্রশ্ন ${n + 1}${a?.selected != null ? " উত্তর দেওয়া" : ""}${a?.marked ? " চিহ্নিত" : ""}`}
            className={`h-9 w-9 rounded-lg border text-xs ${n === i ? "border-brand bg-brand text-brand-ink" : a?.marked ? "border-amber bg-amber/20" : a?.selected != null ? "border-teal/60 bg-teal/10" : "border-line"}`}>{n + 1}</button>;
        })}
      </nav>
      <section className="rounded-[var(--radius-card)] border border-line bg-surface p-4">
        <h1 className="text-lg font-semibold leading-relaxed"><RichText text={q.stem_bn} /></h1>
        <QuestionImage path={q.stem_image_path} />
        <ul className="mt-4 space-y-2" role="radiogroup" aria-label="বিকল্প">
          {q.options.map((o) => (
            <li key={o.label}>
              <button role="radio" aria-checked={cur.selected === o.label} onClick={() => save(q.id, cur.selected === o.label ? null : o.label, cur.marked)}
                className={`flex min-h-12 w-full items-start gap-3 rounded-xl border px-3 py-2 text-left ${cur.selected === o.label ? "border-brand bg-brand/10" : "border-line"}`}>
                <span className="font-semibold">{LABEL[o.label]}.</span><span><RichText text={o.text_bn} /></span>
              </button>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-muted">একই বিকল্পে আবার চাপলে উত্তর মুছে যাবে।</p>
      </section>
      {note && <p role="status" className="text-sm text-danger">{note}</p>}
      <div className="flex flex-wrap justify-between gap-2">
        <button disabled={i === 0} onClick={() => setI(i - 1)} className="h-11 rounded-xl border border-line px-4 text-sm disabled:opacity-40">আগের</button>
        <button onClick={() => save(q.id, cur.selected, !cur.marked)} aria-pressed={cur.marked} className="h-11 rounded-xl border border-line px-4 text-sm">{cur.marked ? "চিহ্ন সরান" : "পরে দেখব"}</button>
        <button disabled={i === data.questions.length - 1} onClick={() => setI(i + 1)} className="h-11 rounded-xl bg-brand px-4 text-sm font-semibold text-brand-ink disabled:opacity-40">পরের</button>
      </div>
      <div className="border-t border-line pt-4">
        {!confirming ? <button onClick={() => setConfirming(true)} className="h-11 rounded-xl border border-line px-4 text-sm">জমা দিন</button> : (
          <div role="alertdialog" aria-label="জমা নিশ্চিত করুন" className="space-y-2 rounded-xl border border-line p-3 text-sm">
            <p>{data.attempt.total - answered}টি প্রশ্ন বাকি, {data.questions.filter((x) => ans[x.id]?.marked).length}টি “পরে দেখব” চিহ্নিত। জমা দিলে আর বদলানো যাবে না।</p>
            {unsaved.size > 0 && <p className="text-danger">{unsaved.size}টি উত্তর এখনো সার্ভারে সংরক্ষিত হয়নি। এখন জমা দিলে সেগুলো গণনা হবে না।</p>}
            <div className="flex gap-2">
              <button disabled={pending} onClick={() => submitForm.current?.requestSubmit()} className="h-11 rounded-xl bg-brand px-4 font-semibold text-brand-ink">হ্যাঁ, জমা দিন</button>
              <button onClick={() => setConfirming(false)} className="h-11 rounded-xl border border-line px-4">ফিরে যান</button>
            </div>
          </div>
        )}
      </div>
      <form ref={submitForm} action={submitExam.bind(null, id)} className="hidden" />
    </main>
  );
}
