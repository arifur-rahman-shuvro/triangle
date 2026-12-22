"use client";
import { useCallback, useEffect, useState } from "react";
import { dequeue, listQueue } from "@/lib/offline/db";
import { syncOffline } from "@/lib/student/engagement";

/** Sends answers given offline once the student is online and signed in. Resending is safe. */
export function SyncAgent({ userId }: { userId: string }) {
  const [msg, setMsg] = useState<string | null>(null);
  const run = useCallback(async () => {
    try {
      const mine = (await listQueue()).filter((q) => q.owner === userId);
      if (!mine.length || !navigator.onLine) return;
      for (let i = 0; i < mine.length; i += 200) {
        const part = mine.slice(i, i + 200);
        const r = await syncOffline(userId, part.map(({ run_id, question_id, label, answered_at }) => ({ run_id, question_id, label, answered_at })));
        if (r.error) { setMsg("অফলাইনের উত্তর এখনো জমা হয়নি; পরে আবার চেষ্টা হবে।"); return; }
        for (const q of part) await dequeue(q.key);
      }
      setMsg(`অফলাইনে দেওয়া ${mine.length}টি উত্তর জমা হয়েছে।`);
    } catch { /* storage unavailable (private mode): nothing to sync */ }
  }, [userId]);
  useEffect(() => {
    const t = setTimeout(run, 0);
    window.addEventListener("online", run);
    return () => { clearTimeout(t); window.removeEventListener("online", run); };
  }, [run]);
  return msg ? <p role="status" className="mx-5 mb-2 rounded-xl bg-surface-2 px-4 py-2 text-sm">{msg}</p> : null;
}
