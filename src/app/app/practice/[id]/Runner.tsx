"use client";
import { useRef, useState, useTransition } from "react";
import { Bookmark, Flag } from "lucide-react";
import { RichText } from "@/components/RichText";
import { QuestionImage } from "@/components/QuestionImage";
import { ReadAloud } from "@/components/ReadAloud";
import { saveConfidence, submitAnswer, finishSession, toggleBookmark, reportQuestion } from "@/lib/student/actions";

type Q = { id: string; stem_bn: string; stem_image_path?: string | null; options: { label: number; text_bn: string }[]; provenance: string; board: string | null; year: number | null; bookmarked: boolean };
type Ans = { selected: number; correct?: boolean; correct_label?: number; explanation?: string | null; rationales?: Record<string, string> };
export type RunnerData = { session: { id: string; status: string; feedback: "instant" | "end"; total: number }; questions: Q[]; answers: Record<string, Ans> };

const PROV: Record<string, string> = { board_exact: "হুবহু বোর্ড প্রশ্ন", board_style: "বোর্ড-ধাঁচের", admin_curated: "কিউরেটেড", adapted: "অভিযোজিত", ai_draft: "খসড়া" };
const REASONS: [string, string][] = [["wrong_answer", "উত্তর ভুল মনে হচ্ছে"], ["typo", "বানান/টাইপো"], ["unclear", "প্রশ্ন অস্পষ্ট"], ["out_of_syllabus", "সিলেবাসের বাইরে"], ["other", "অন্য কিছু"]];
const BN = "০১২৩৪৫৬৭৮৯";
const bn = (n: number) => String(n).replace(/\d/g, (d) => BN[+d]);
const now = () => Date.now();
const LABEL = ["", "ক", "খ", "গ", "ঘ", "ঙ", "চ"];

export function Runner({ id, data }: { id: string; data: RunnerData }) {
  const [i, setI] = useState(() => Math.max(0, data.questions.findIndex((q) => !data.answers[q.id])));
  const [answers, setAnswers] = useState(data.answers);
  const [marks, setMarks] = useState<Record<string, boolean>>(() => Object.fromEntries(data.questions.map((q) => [q.id, q.bookmarked])));
  const [msg, setMsg] = useState<string | null>(null);
  const [reporting, setReporting] = useState(false);
  const [pending, start] = useTransition();
  const [guess, setGuess] = useState<Record<string, boolean>>({});
  const shown = useRef(now());
  const q = data.questions[i];
  const a = answers[q.id];
  const instant = data.session.feedback === "instant";
  const answeredN = Object.keys(answers).length;

  const go = (n: number) => { setI(n); setMsg(null); setReporting(false); shown.current = now(); };
  const pick = (label: number) => {
    if (a && instant) return;
    setMsg(null);
    start(async () => {
      const r = await submitAnswer(id, q.id, label, now() - shown.current);
      if (r.error === "exam_in_progress") setMsg("মক পরীক্ষা চলছে; পরীক্ষা শেষ করে অনুশীলনে ফিরুন।");
      else if (r.error || !r.data) setMsg("উত্তর জমা হয়নি। ইন্টারনেট দেখে আবার চেষ্টা করুন।");
      else { setAnswers((p) => ({ ...p, [q.id]: r.data! })); await saveConfidence(id, q.id, !guess[q.id]); }
    });
  };
  const mark = () => {
    const next = !marks[q.id];
    setMarks((p) => ({ ...p, [q.id]: next }));
    start(async () => { const r = await toggleBookmark(q.id, next); if (r.error) { setMarks((p) => ({ ...p, [q.id]: !next })); setMsg("বুকমার্ক হয়নি।"); } });
  };
  const report = (fd: FormData) => start(async () => {
    const r = await reportQuestion({ question: q.id, reason: fd.get("reason"), note: fd.get("note") });
    setMsg(r.error ?? "রিপোর্টের জন্য ধন্যবাদ। আমাদের টিম দেখবে।"); if (!r.error) setReporting(false);
  });

  return (
    <main className="space-y-4 px-5 py-4">
      <header className="flex items-center justify-between text-sm">
        <span className="font-semibold">প্রশ্ন {bn(i + 1)}/{bn(data.session.total)}</span>
        <span className="text-muted">উত্তর দেওয়া হয়েছে {bn(answeredN)}টি</span>
      </header>
      <nav aria-label="প্রশ্ন তালিকা" className="flex flex-wrap gap-1.5">
        {data.questions.map((x, n) => (
          <button key={x.id} onClick={() => go(n)} aria-label={`প্রশ্ন ${bn(n + 1)}${answers[x.id] ? " উত্তর দেওয়া" : ""}`} aria-current={n === i}
            className={`h-9 w-9 rounded-lg border text-xs ${n === i ? "border-brand bg-brand text-brand-ink" : answers[x.id] ? "border-teal/60 bg-teal/10" : "border-line"}`}>{bn(n + 1)}</button>
        ))}
      </nav>
      <section className="rounded-[var(--radius-card)] border border-line bg-surface p-4">
        <p className="mb-2 text-xs text-muted">{PROV[q.provenance]}{q.provenance === "board_exact" && q.board ? ` · ${q.board} ${q.year}` : ""}</p>
        <h1 className="text-lg font-semibold leading-relaxed"><RichText text={q.stem_bn} /></h1>
        <QuestionImage path={q.stem_image_path} />
        <ReadAloud text={`${q.stem_bn}। ${q.options.map((o) => `${LABEL[o.label]}: ${o.text_bn}`).join("। ")}`} />
        <label className="mt-2 flex min-h-9 items-center gap-2 text-sm text-muted">
          <input type="checkbox" checked={!!guess[q.id]} disabled={!!a && instant} onChange={(e) => { const g = e.target.checked; setGuess((p) => ({ ...p, [q.id]: g })); if (a) start(() => saveConfidence(id, q.id, !g)); }} /> আন্দাজে দিচ্ছি
        </label>
        <ul className="mt-2 space-y-2" role="radiogroup" aria-label="বিকল্প">
          {q.options.map((o) => {
            const chosen = a?.selected === o.label;
            const reveal = a && instant;
            const isKey = reveal && a.correct_label === o.label;
            const cls = isKey ? "border-teal bg-teal/10" : reveal && chosen ? "border-danger bg-danger/10" : chosen ? "border-brand bg-brand/10" : "border-line";
            return (
              <li key={o.label}>
                <button role="radio" aria-checked={chosen} disabled={pending || (!!a && instant)} onClick={() => pick(o.label)}
                  className={`flex min-h-12 w-full items-start gap-3 rounded-xl border px-3 py-2 text-left ${cls}`}>
                  <span className="font-semibold">{LABEL[o.label]}.</span><span><RichText text={o.text_bn} /></span>
                  {isKey && <span className="ml-auto text-xs font-semibold text-teal">সঠিক</span>}
                  {reveal && chosen && !isKey && <span className="ml-auto text-xs font-semibold text-danger">আপনার উত্তর</span>}
                </button>
              </li>
            );
          })}
        </ul>
        {a && instant && (
          <div role="status" className="mt-4 rounded-xl bg-surface-2 p-3 text-sm">
            <p className="font-semibold">{a.correct ? "সঠিক উত্তর ✔" : `ভুল। সঠিক উত্তর: ${LABEL[a.correct_label ?? 0]}`}</p>
            {a.explanation ? <p className="mt-1"><RichText text={a.explanation} /></p> : <p className="mt-1 text-muted">এই প্রশ্নের ব্যাখ্যা এখনো যুক্ত হয়নি।</p>}
            {!a.correct && a.rationales?.[String(a.selected)] && <p className="mt-1 text-muted">আপনার বিকল্পটি কেন নয়: <RichText text={a.rationales[String(a.selected)]} /></p>}
          </div>
        )}
        {a && !instant && <p className="mt-3 text-xs text-muted">উত্তর সংরক্ষিত। শেষ করার আগে বদলানো যাবে।</p>}
      </section>
      {msg && <p role="status" className="text-sm">{msg}</p>}
      <div className="flex gap-2">
        <button onClick={mark} aria-pressed={marks[q.id]} className="flex h-11 items-center gap-1 rounded-xl border border-line px-3 text-sm"><Bookmark size={16} fill={marks[q.id] ? "currentColor" : "none"} /> বুকমার্ক</button>
        <button onClick={() => setReporting((v) => !v)} className="flex h-11 items-center gap-1 rounded-xl border border-line px-3 text-sm"><Flag size={16} /> সমস্যা জানান</button>
      </div>
      {reporting && (
        <form action={report} className="space-y-2 rounded-xl border border-line p-3 text-sm">
          <select name="reason" className="h-11 w-full rounded-xl border border-line bg-surface px-2">{REASONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          <textarea name="note" maxLength={500} rows={2} placeholder="কিছু লিখতে চাইলে (ঐচ্ছিক)" className="w-full rounded-xl border border-line bg-surface p-2" />
          <button disabled={pending} className="h-11 rounded-xl bg-brand px-4 font-semibold text-brand-ink">পাঠান</button>
        </form>
      )}
      <div className="flex justify-between gap-2">
        <button disabled={i === 0} onClick={() => go(i - 1)} className="h-11 rounded-xl border border-line px-4 text-sm disabled:opacity-40">আগের</button>
        {i < data.questions.length - 1
          ? <button onClick={() => go(i + 1)} className="h-11 rounded-xl bg-brand px-4 text-sm font-semibold text-brand-ink">পরের</button>
          : <form action={finishSession.bind(null, id)}><button className="h-11 rounded-xl bg-brand px-4 text-sm font-semibold text-brand-ink">শেষ করুন</button></form>}
      </div>
      {i < data.questions.length - 1 && (
        <form action={finishSession.bind(null, id)}>
          <button className="text-sm text-muted underline"
            onClick={(e) => { if (answeredN < data.questions.length && !confirm(`${bn(data.questions.length - answeredN)}টি প্রশ্ন বাকি। তবুও শেষ করবেন?`)) e.preventDefault(); }}>
            এখনই শেষ করুন
          </button>
        </form>
      )}
    </main>
  );
}
