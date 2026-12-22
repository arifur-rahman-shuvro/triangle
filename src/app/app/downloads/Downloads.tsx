"use client";
import { useEffect, useState } from "react";
import { listPacks, removePack, savePack, type Pack } from "@/lib/offline/db";
import { downloadPack } from "@/lib/student/engagement";

export function Downloads({ owner, chapters }: { owner: string; chapters: { id: string; title: string; count: number }[] }) {
  const [packs, setPacks] = useState<Record<string, Pack>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const load = async () => {
    try {
      const all = await listPacks();
      // packs saved by another account on this device are removed
      for (const p of all) if (p.owner !== owner) await removePack(p.chapter_id);
      setPacks(Object.fromEntries(all.filter((p) => p.owner === owner).map((p) => [p.chapter_id, p])));
    } catch { setMsg("এই ব্রাউজারে ডিভাইস স্টোরেজ ব্যবহার করা যাচ্ছে না।"); }
  };
  useEffect(() => { const t = setTimeout(load, 0); return () => clearTimeout(t); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const get = async (id: string) => {
    setBusy(id); setMsg(null);
    try {
      const r = await downloadPack(id);
      if (r.error || !r.pack) setMsg(r.error ?? "ডাউনলোড করা যায়নি।");
      else { await savePack({ ...(r.pack as unknown as Pack), owner: r.owner!, saved_at: new Date().toISOString() }); await load(); }
    } catch { setMsg("ডাউনলোড করা যায়নি। ইন্টারনেট দেখুন।"); }
    setBusy(null);
  };

  if (!chapters.length) return <p className="rounded-[var(--radius-card)] border border-line bg-surface p-5 text-sm text-muted">ডাউনলোড করার মতো প্রকাশিত প্রশ্ন এখনো নেই।</p>;
  return (
    <div className="space-y-2">
      {msg && <p role="alert" className="text-sm text-danger">{msg}</p>}
      {chapters.map((c) => (
        <div key={c.id} className="flex items-center justify-between gap-3 rounded-[var(--radius-card)] border border-line bg-surface p-4 text-sm">
          <div><p className="font-medium">{c.title}</p><p className="text-muted">{packs[c.id] ? `ডিভাইসে আছে (${packs[c.id].questions.length}টি)` : `${c.count}টি প্রশ্ন`}</p></div>
          <div className="flex shrink-0 gap-2">
            <button disabled={busy === c.id} onClick={() => get(c.id)} className="h-11 rounded-xl bg-brand px-3 font-semibold text-brand-ink disabled:opacity-50">{busy === c.id ? "…" : packs[c.id] ? "হালনাগাদ" : "ডাউনলোড"}</button>
            {packs[c.id] && <button onClick={async () => { await removePack(c.id); await load(); }} className="h-11 rounded-xl border border-line px-3">মুছুন</button>}
          </div>
        </div>
      ))}
    </div>
  );
}
