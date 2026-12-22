import Link from "next/link";
import { Logo } from "@/components/brand/Logo";

export function LegalPage({ title, sections }: { title: string; sections: [string, string][] }) {
  const support = process.env.NEXT_PUBLIC_SUPPORT_EMAIL;
  return (
    <main className="mx-auto max-w-2xl space-y-4 px-5 py-8">
      <Link href="/"><Logo size={28} /></Link>
      <h1 className="text-2xl font-bold">{title}</h1>
      <p className="rounded-xl bg-surface-2 p-3 text-sm">খসড়া — পরিচালক ও আইন-সচেতন কারও পর্যালোচনা বাকি। সর্বশেষ হালনাগাদ: ২২ ডিসেম্বর ২০২৬।</p>
      {sections.map(([h, t]) => (<section key={h}><h2 className="font-semibold">{h}</h2><p className="mt-1 text-sm leading-7">{t}</p></section>))}
      <section><h2 className="font-semibold">যোগাযোগ</h2><p className="mt-1 text-sm">{support ? <a className="underline" href={`mailto:${support}`}>{support}</a> : "সাপোর্ট ইমেইল এখনো যুক্ত হয়নি। প্রশ্নের ভুল জানাতে অ্যাপের “সমস্যা জানান” বোতাম ব্যবহার করুন।"}</p></section>
    </main>
  );
}
