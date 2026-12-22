"use client";
import { useEffect } from "react";
import { logClientError } from "@/lib/system/actions";

export function ErrorView({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { logClientError(location.pathname, error.digest ? `digest ${error.digest}` : error.message).catch(() => {}); }, [error]);
  return (
    <main className="space-y-3 px-5 py-8">
      <h1 className="text-xl font-bold">কিছু একটা ভেঙেছে</h1>
      <p className="text-sm text-muted">আবার চেষ্টা করুন। সমস্যা থাকলে ইন্টারনেট দেখে পরে আসুন।</p>
      <button onClick={reset} className="h-11 rounded-xl bg-brand px-4 font-semibold text-brand-ink">আবার চেষ্টা</button>
    </main>
  );
}
