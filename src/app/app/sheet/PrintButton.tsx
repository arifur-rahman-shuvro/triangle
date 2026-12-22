"use client";
export function PrintButton() {
  return <button onClick={() => window.print()} className="h-11 rounded-xl border border-line px-4 text-sm print:hidden">প্রিন্ট</button>;
}
