"use client";
import { useState } from "react";
import { saveMistakeReason } from "@/lib/student/actions";
import { REASONS } from "@/lib/student/mistakes";

export function MistakeReason({ question, initial }: { question: string; initial?: string }) {
  const [msg, setMsg] = useState("");
  return (
    <label className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted">কেন ভুল হলো?
      <select defaultValue={initial ?? ""} className="h-9 rounded-lg border border-line bg-surface px-2"
        onChange={async (e) => { const r = await saveMistakeReason(question, e.target.value); setMsg(r.error ? "সংরক্ষণ হয়নি" : "সংরক্ষিত"); }}>
        <option value="" disabled>বেছে নিন</option>
        {Object.entries(REASONS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
      </select>
      <span role="status">{msg}</span>
    </label>
  );
}
