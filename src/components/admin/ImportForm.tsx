"use client";
import { useActionState, useState } from "react";
import Link from "next/link";
import { runImport, type ImportState } from "@/lib/admin/import";
import { input, btn, btnGhost } from "./Flash";

const SAMPLE = `{
  "questions": [
    {
      "subject": "বিষয়ের নাম (কারিকুলামে যেমন আছে)",
      "paper": "১ম পত্র (ঐচ্ছিক)",
      "chapter": 1,
      "topic": "টপিকের নাম (ঐচ্ছিক)",
      "stem_bn": "এখানে প্রশ্ন লিখুন; ফর্মুলা: $x^2$",
      "options": ["অপশন ক", "অপশন খ", "অপশন গ", "অপশন ঘ"],
      "correct": 2,
      "explanation_bn": "ব্যাখ্যা (ঐচ্ছিক)",
      "rationales": { "1": "অপশন ১ কেন ভুল (ঐচ্ছিক)" },
      "difficulty": 2,
      "provenance": "admin_curated",
      "source_note": "ঐচ্ছিক"
    }
  ]
}`;

const BADGE: Record<string, string> = {
  ok: "text-teal", imported: "text-teal", error: "text-danger", duplicate: "text-amber",
};
const LABEL: Record<string, string> = { ok: "বৈধ", imported: "ইম্পোর্ট হয়েছে", error: "ত্রুটি", duplicate: "ডুপ্লিকেট (বাদ)" };

export function ImportForm({ versions }: { versions: { id: string; label: string }[] }) {
  const [state, action, pending] = useActionState<ImportState, FormData>(runImport, {});
  const [json, setJson] = useState("");
  const s = state.summary;
  return (
    <div className="space-y-5">
      <form action={action} className="space-y-3">
        <label className="block"><span className="mb-1 block text-sm font-medium">কোন সিলেবাস সংস্করণের অধ্যায়ে যাবে</span>
          <select name="version_id" className={input} required>{versions.map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}</select></label>
        <label className="block"><span className="mb-1 block text-sm font-medium">JSON ফাইল (.json)</span>
          <input type="file" accept="application/json,.json" className="text-sm"
            onChange={async (e) => { const f = e.target.files?.[0]; if (f) setJson(await f.text()); }} /></label>
        <label className="block"><span className="mb-1 block text-sm font-medium">অথবা এখানে পেস্ট করুন</span>
          <textarea name="json" value={json} onChange={(e) => setJson(e.target.value)} rows={12} spellCheck={false}
            className="w-full rounded-xl border border-line bg-surface p-3 font-mono text-xs" required /></label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="allow_duplicates" /> সম্ভাব্য ডুপ্লিকেট হলেও ইম্পোর্ট করুন</label>
        <div className="flex flex-wrap gap-2">
          <button name="mode" value="validate" disabled={pending} className={btnGhost}>{pending ? "অপেক্ষা করুন…" : "প্রথমে যাচাই করুন"}</button>
          <button name="mode" value="import" disabled={pending} className={btn}>যাচাই করে ইম্পোর্ট করুন (ড্রাফ্ট হিসেবে)</button>
        </div>
      </form>

      {state.fatal && <p role="alert" className="rounded-xl border border-danger/40 px-4 py-3 text-sm text-danger">{state.fatal}</p>}
      {s && (
        <section aria-live="polite" className="space-y-3">
          <p className="rounded-xl bg-surface-2 p-3 text-sm">
            {state.mode === "import" ? "ইম্পোর্ট সম্পন্ন" : "যাচাই সম্পন্ন (কিছুই সংরক্ষণ হয়নি)"} — মোট {s.total}, বৈধ {s.ok}, ইম্পোর্ট {s.imported}, ডুপ্লিকেট {s.duplicates}, ত্রুটি {s.errors}
            {state.mode === "import" && s.imported > 0 && <> · <Link href="/admin/questions?status=draft" className="text-brand underline">ড্রাফ্ট দেখুন</Link></>}
          </p>
          <ul className="divide-y divide-line rounded-xl border border-line bg-surface text-sm">
            {state.rows?.map((r) => (
              <li key={r.index} className="px-4 py-2">
                <span className={`font-medium ${BADGE[r.status]}`}>#{r.index} · {LABEL[r.status]}</span>
                <span className="ml-2 text-muted">{r.stem}</span>
                {r.messages.map((m, i) => <p key={i} className="text-xs text-muted">• {m}</p>)}
                {r.id && <Link href={`/admin/questions/${r.id}`} className="text-xs text-brand underline">খুলুন</Link>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <details className="rounded-xl border border-line bg-surface p-4">
        <summary className="cursor-pointer text-sm font-medium">ফরম্যাট ও নমুনা</summary>
        <ul className="my-3 list-disc space-y-1 pl-5 text-xs text-muted">
          <li>একবারে সর্বোচ্চ ২০০টি প্রশ্ন। সব প্রশ্ন ড্রাফ্ট হিসেবে ঢোকে; প্রকাশের আগে সাধারণ রিভিউ ধাপ পার হতে হবে।</li>
          <li><code>subject</code>, <code>paper</code>, <code>chapter</code>, <code>topic</code>, <code>board</code> কারিকুলামে যে নামে আছে হুবহু সেই নামে লিখুন।</li>
          <li><code>correct</code> হলো সঠিক অপশনের ক্রম (১ থেকে শুরু)। <code>provenance</code>: board_exact, board_style, admin_curated, adapted, ai_draft।</li>
          <li><code>board</code> ও <code>year</code> শুধু <code>board_exact</code>-এ দেওয়া যাবে। উৎস অজানা হলে বোর্ড/সাল কখনো অনুমান করে বসাবেন না।</li>
        </ul>
        <pre className="overflow-x-auto rounded-lg bg-surface-2 p-3 text-xs">{SAMPLE}</pre>
        <button type="button" className="mt-2 text-sm text-brand underline" onClick={() => setJson(SAMPLE)}>নমুনাটি ঘরে বসান (শুধু ফরম্যাট দেখার জন্য)</button>
      </details>
    </div>
  );
}
