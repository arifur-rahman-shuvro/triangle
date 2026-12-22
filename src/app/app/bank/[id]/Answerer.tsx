"use client";
import { useState, useTransition } from "react";
import { Bookmark } from "lucide-react";
import { RichText } from "@/components/RichText";
import { revealQuestion, toggleBookmark } from "@/lib/student/actions";

const LABEL = ["", "ক", "খ", "গ", "ঘ", "ঙ", "চ"];
type Key = { correct_label: number; explanation: string | null; rationales: Record<string, string> | null };

export function Answerer({ id, options, bookmarked }: { id: string; options: { label: number; text_bn: string }[]; bookmarked: boolean }) {
  const [sel, setSel] = useState<number | null>(null);
  const [key, setKey] = useState<Key | null>(null);
  const [mark, setMark] = useState(bookmarked);
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const pick = (label: number) => start(async () => {
    setSel(label); setMsg(null);
    const r = await revealQuestion(id, label);
    if ("error" in r) { setSel(null); setMsg(r.error ?? "উত্তর আনা যায়নি"); } else setKey(r.data);
  });
  return (
    <>
      <ul className="mt-4 space-y-2">
        {options.map((o) => {
          const cls = key?.correct_label === o.label ? "border-teal bg-teal/10" : key && sel === o.label ? "border-danger bg-danger/10" : "border-line";
          return <li key={o.label}><button disabled={!!key || pending} onClick={() => pick(o.label)} className={`flex min-h-12 w-full gap-3 rounded-xl border px-3 py-2 text-left ${cls}`}>
            <span className="font-semibold">{LABEL[o.label]}.</span><span><RichText text={o.text_bn} /></span></button></li>;
        })}
      </ul>
      {key && (
        <div role="status" className="mt-4 rounded-xl bg-surface-2 p-3 text-sm">
          <p className="font-semibold">{sel === key.correct_label ? "সঠিক উত্তর ✔" : `ভুল। সঠিক উত্তর: ${LABEL[key.correct_label]}`}</p>
          {key.explanation && <p className="mt-1"><RichText text={key.explanation} /></p>}
          {sel !== key.correct_label && sel && key.rationales?.[String(sel)] && <p className="mt-1 text-muted"><RichText text={key.rationales[String(sel)]} /></p>}
          <p className="mt-2 text-xs text-muted">প্রশ্নব্যাংকে দেওয়া উত্তর অগ্রগতি বা পয়েন্টে গোনা হয় না।</p>
        </div>
      )}
      {msg && <p role="alert" className="mt-2 text-sm text-danger">{msg}</p>}
      <button aria-pressed={mark} onClick={() => { const next = !mark; setMark(next); start(async () => { const r = await toggleBookmark(id, next); if (r.error) setMark(!next); }); }}
        className="mt-4 flex h-11 items-center gap-1 rounded-xl border border-line px-3 text-sm"><Bookmark size={16} fill={mark ? "currentColor" : "none"} /> বুকমার্ক</button>
    </>
  );
}
