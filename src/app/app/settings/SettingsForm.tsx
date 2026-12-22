"use client";
import { useSyncExternalStore } from "react";

type Prefs = { theme?: "light" | "dark" | ""; size?: number; calm?: boolean };
const KEY = "trivuz-prefs";
const listeners = new Set<() => void>();
const read = () => { try { return localStorage.getItem(KEY) ?? "{}"; } catch { return "{}"; } };
const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };

function save(next: Prefs) {
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* private mode: applies for this visit only */ }
  const r = document.documentElement;
  if (next.theme) r.dataset.theme = next.theme; else delete r.dataset.theme;
  r.style.fontSize = next.size ? `${next.size}%` : "";
  if (next.calm) r.dataset.calm = "1"; else delete r.dataset.calm;
  listeners.forEach((f) => f());
}

export function SettingsForm() {
  const raw = useSyncExternalStore(subscribe, read, () => "{}");
  let p: Prefs = {};
  try { p = JSON.parse(raw); } catch { /* ignore */ }
  const select = "mt-1 h-11 w-full rounded-xl border border-line bg-surface px-2";
  return (
    <div className="space-y-3 text-sm">
      <label className="block">থিম<select className={select} value={p.theme ?? ""} onChange={(e) => save({ ...p, theme: e.target.value as Prefs["theme"] })}>
        <option value="">ডিভাইস অনুযায়ী</option><option value="light">হালকা</option><option value="dark">গাঢ়</option></select></label>
      <label className="block">লেখার আকার<select className={select} value={p.size ?? 100} onChange={(e) => save({ ...p, size: Number(e.target.value) })}>
        <option value={100}>স্বাভাবিক</option><option value={115}>বড়</option><option value={130}>আরও বড়</option></select></label>
      <label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={!!p.calm} onChange={(e) => save({ ...p, calm: e.target.checked })} /> অ্যানিমেশন বন্ধ রাখুন</label>
      <p className="text-muted">এই পছন্দ শুধু এই ডিভাইসে থাকে।</p>
    </div>
  );
}
