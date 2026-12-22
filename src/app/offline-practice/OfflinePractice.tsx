"use client";
import { useEffect, useState } from "react";
import { RichText } from "@/components/RichText";
import { enqueue, listPacks, type Pack } from "@/lib/offline/db";

const LABEL = ["", "ক", "খ", "গ", "ঘ", "ঙ", "চ"];
const newId = () => crypto.randomUUID();
const stamp = () => new Date().toISOString();

export function OfflinePractice() {
  const [packs, setPacks] = useState<Pack[] | null>(null);
  const [pack, setPack] = useState<Pack | null>(null);
  const [run, setRun] = useState("");
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<Record<string, number>>({});
  const [warn, setWarn] = useState(false);
  useEffect(() => { listPacks().then(setPacks).catch(() => setPacks([])); }, []);

  const begin = (p: Pack) => { setPack(p); setRun(newId()); setI(0); setPicked({}); };
  if (!packs) return <main className="mx-auto max-w-xl p-5 text-sm">লোড হচ্ছে…</main>;
  if (!pack) return (
    <main className="mx-auto max-w-xl space-y-4 p-5">
      <h1 className="text-2xl font-bold">ত্রিভুজ — অফলাইন অনুশীলন</h1>
      <p className="text-sm text-muted">ইন্টারনেট ছাড়া ডাউনলোড করা প্রশ্নে অনুশীলন। উত্তরগুলো পরে অনলাইনে এলে আপনার অগ্রগতিতে যোগ হবে।</p>
      {packs.length === 0 ? <p className="rounded-[var(--radius-card)] border border-line bg-surface p-5 text-sm">এই ডিভাইসে কোনো প্যাক নেই। অনলাইনে থাকা অবস্থায় “অফলাইন ডাউনলোড” থেকে অধ্যায় নামান।</p>
        : packs.map((p) => (
          <button key={p.chapter_id} onClick={() => begin(p)} className="block w-full rounded-[var(--radius-card)] border border-line bg-surface p-4 text-left text-sm">
            <span className="block font-medium">{p.subject} · অধ্যায় {p.number}: {p.name}</span><span className="text-muted">{p.questions.length}টি প্রশ্ন</span>
          </button>))}
      <a href="/app" className="inline-block text-sm underline">অনলাইন হোমে যান</a>
    </main>
  );
  const q = pack.questions[i];
  const sel = picked[q.id];
  const pick = async (label: number) => {
    if (sel) return;
    setPicked((p) => ({ ...p, [q.id]: label }));
    try { await enqueue({ key: `${run}:${q.id}`, owner: pack.owner, run_id: run, question_id: q.id, label, answered_at: stamp() }); }
    catch { setWarn(true); }
  };
  const correct = pack.questions.filter((x) => picked[x.id] === x.correct).length;
  return (
    <main className="mx-auto max-w-xl space-y-4 p-5">
      <header className="flex justify-between text-sm"><button onClick={() => setPack(null)} className="underline">← প্যাক তালিকা</button><span>{i + 1}/{pack.questions.length} · সঠিক {correct}/{Object.keys(picked).length}</span></header>
      {warn && <p role="alert" className="text-sm text-danger">উত্তর ডিভাইসে সংরক্ষণ করা যাচ্ছে না; পরে অগ্রগতিতে যোগ হবে না।</p>}
      <section className="rounded-[var(--radius-card)] border border-line bg-surface p-4">
        <h1 className="text-lg font-semibold leading-relaxed"><RichText text={q.stem} /></h1>
        <ul className="mt-4 space-y-2">
          {q.options.map((o) => {
            const cls = sel && o.label === q.correct ? "border-teal bg-teal/10" : sel === o.label ? "border-danger bg-danger/10" : "border-line";
            return <li key={o.label}><button disabled={!!sel} onClick={() => pick(o.label)} className={`flex min-h-12 w-full gap-3 rounded-xl border px-3 py-2 text-left ${cls}`}>
              <span className="font-semibold">{LABEL[o.label]}.</span><span><RichText text={o.text} /></span></button></li>;
          })}
        </ul>
        {sel && <div role="status" className="mt-4 rounded-xl bg-surface-2 p-3 text-sm"><p className="font-semibold">{sel === q.correct ? "সঠিক উত্তর ✔" : `ভুল। সঠিক উত্তর: ${LABEL[q.correct]}`}</p>
          {q.explanation && <p className="mt-1"><RichText text={q.explanation} /></p>}</div>}
      </section>
      <div className="flex justify-between">
        <button disabled={i === 0} onClick={() => setI(i - 1)} className="h-11 rounded-xl border border-line px-4 text-sm disabled:opacity-40">আগের</button>
        <button disabled={i === pack.questions.length - 1} onClick={() => setI(i + 1)} className="h-11 rounded-xl bg-brand px-4 text-sm font-semibold text-brand-ink disabled:opacity-40">পরের</button>
      </div>
    </main>
  );
}
