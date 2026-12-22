"use client";
import { useState } from "react";
import { saveQuestion } from "@/lib/admin/actions";
import { input, btn } from "./Flash";
import { RichText } from "@/components/RichText";
import { ImageField } from "./ImageField";

type Chapter = { id: string; label: string };
type Topic = { id: string; chapter_id: string; name: string };
type Board = { id: string; name: string };
export type QuestionInitial = {
  id?: string; chapter_id?: string; topic_id?: string | null; stem_bn?: string; difficulty?: number | null;
  stem_image_path?: string | null; provenance?: string; source_board_id?: string | null; source_year?: number | null; source_note?: string | null;
  options?: string[]; correct_label?: number; explanation_bn?: string | null; rationales?: Record<string, string>;
};

const PROVENANCE = [
  ["admin_curated", "অ্যাডমিন-কিউরেটেড অনুশীলন প্রশ্ন"],
  ["board_style", "বোর্ড-ধাঁচের মৌলিক প্রশ্ন"],
  ["adapted", "অভিযোজিত প্রশ্ন"],
  ["board_exact", "হুবহু বোর্ড প্রশ্ন (বোর্ড ও সাল আবশ্যক)"],
  ["ai_draft", "এআই-সহায়তায় খসড়া (কখনো প্রকাশযোগ্য নয়)"],
] as const;

export function QuestionForm({ chapters, topics, boards, initial = {} }: {
  chapters: Chapter[]; topics: Topic[]; boards: Board[]; initial?: QuestionInitial;
}) {
  const [chapter, setChapter] = useState(initial.chapter_id ?? chapters[0]?.id ?? "");
  const [prov, setProv] = useState(initial.provenance ?? "admin_curated");
  const [opts, setOpts] = useState<string[]>(initial.options?.length ? initial.options : ["", "", "", ""]);
  const [stem, setStem] = useState(initial.stem_bn ?? "");
  const [correct, setCorrect] = useState(initial.correct_label ?? 1);
  const letters = ["ক", "খ", "গ", "ঘ", "ঙ", "চ"];

  if (!chapters.length) {
    return <p className="rounded-xl border border-dashed border-line p-6 text-sm text-muted">প্রশ্ন যোগ করার আগে কারিকুলাম ম্যানেজারে অন্তত একটি অধ্যায় তৈরি করুন।</p>;
  }
  return (
    <form action={saveQuestion} className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-4">
        {initial.id && <input type="hidden" name="id" value={initial.id} />}
        <label className="block"><span className="mb-1 block text-sm font-medium">অধ্যায়</span>
          <select name="chapter_id" value={chapter} onChange={(e) => setChapter(e.target.value)} className={input}>
            {chapters.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select></label>
        <label className="block"><span className="mb-1 block text-sm font-medium">টপিক (ঐচ্ছিক)</span>
          <select name="topic_id" defaultValue={initial.topic_id ?? ""} key={chapter} className={input}>
            <option value="">—</option>{topics.filter((t) => t.chapter_id === chapter).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
        <label className="block"><span className="mb-1 block text-sm font-medium">প্রশ্ন (গণিত/রসায়ন: $x^2$, $H_2O$)</span>
          <textarea name="stem_bn" value={stem} onChange={(e) => setStem(e.target.value)} rows={4} required
            className="w-full rounded-xl border border-line bg-surface p-3 text-sm" /></label>

        <ImageField initial={initial.stem_image_path} />

        <fieldset className="space-y-2"><legend className="mb-1 text-sm font-medium">অপশন (সঠিকটি বেছে নিন)</legend>
          {opts.map((o, i) => (
            <div key={i} className="space-y-1">
              <div className="flex items-center gap-2">
                <input type="radio" name="correct_label" value={i + 1} checked={correct === i + 1} onChange={() => setCorrect(i + 1)}
                  aria-label={`${letters[i]} সঠিক উত্তর`} className="size-5 accent-[var(--primary)]" />
                <span className="w-6 text-sm">{letters[i]}</span>
                <input name="opt" value={o} onChange={(e) => setOpts(opts.map((x, j) => (j === i ? e.target.value : x)))} className={input} required />
              </div>
              <input name={`why_${i + 1}`} defaultValue={initial.rationales?.[String(i + 1)] ?? ""} placeholder="এই অপশন কেন সঠিক/ভুল (ঐচ্ছিক)"
                className="ml-14 h-9 w-[calc(100%-3.5rem)] rounded-lg border border-line bg-surface px-3 text-xs" />
            </div>
          ))}
          <div className="flex gap-2">
            {opts.length < 6 && <button type="button" onClick={() => setOpts([...opts, ""])} className="text-sm text-brand underline">অপশন যোগ</button>}
            {opts.length > 2 && <button type="button" onClick={() => { setOpts(opts.slice(0, -1)); if (correct > opts.length - 1) setCorrect(1); }} className="text-sm text-muted underline">শেষ অপশন বাদ</button>}
          </div>
        </fieldset>

        <label className="block"><span className="mb-1 block text-sm font-medium">ব্যাখ্যা</span>
          <textarea name="explanation_bn" defaultValue={initial.explanation_bn ?? ""} rows={3} className="w-full rounded-xl border border-line bg-surface p-3 text-sm" /></label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block"><span className="mb-1 block text-sm font-medium">কাঠিন্য</span>
            <select name="difficulty" defaultValue={initial.difficulty ?? ""} className={input}>
              <option value="">অনির্ধারিত</option><option value="1">সহজ</option><option value="2">মধ্যম</option><option value="3">কঠিন</option></select></label>
          <label className="block"><span className="mb-1 block text-sm font-medium">উৎসের ধরন</span>
            <select name="provenance" value={prov} onChange={(e) => setProv(e.target.value)} className={input}>
              {PROVENANCE.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
        </div>
        {prov === "board_exact" && (
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block"><span className="mb-1 block text-sm font-medium">বোর্ড</span>
              <select name="source_board_id" defaultValue={initial.source_board_id ?? ""} className={input} required>
                <option value="">—</option>{boards.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
            <label className="block"><span className="mb-1 block text-sm font-medium">সাল</span>
              <input name="source_year" type="number" defaultValue={initial.source_year ?? ""} className={input} required /></label>
          </div>
        )}
        <label className="block"><span className="mb-1 block text-sm font-medium">সূত্রের নোট (বোর্ড/সাল ছাড়া অন্য রেফারেন্স)</span>
          <input name="source_note" defaultValue={initial.source_note ?? ""} className={input} maxLength={500} /></label>
        <button className={btn}>সংরক্ষণ করুন</button>
        <p className="text-xs text-muted">সংরক্ষণ করলে প্রশ্ন ড্রাফ্টে ফিরে যায় এবং নতুন সংস্করণ হিসেবে ইতিহাসে জমা হয়।</p>
      </div>

      <aside className="lg:sticky lg:top-4 lg:self-start">
        <h2 className="mb-2 text-sm font-semibold text-muted">শিক্ষার্থী যেভাবে দেখবে</h2>
        <div className="rounded-[var(--radius-card)] border border-line bg-surface p-4">
          <p className="mb-3 leading-8"><RichText text={stem || "প্রশ্ন এখানে দেখা যাবে"} /></p>
          <ul className="space-y-2">
            {opts.map((o, i) => (
              <li key={i} className="flex gap-3 rounded-xl border border-line px-3 py-2 text-sm"><span className="text-muted">{letters[i]}</span><RichText text={o || "…"} /></li>
            ))}
          </ul>
        </div>
      </aside>
    </form>
  );
}
