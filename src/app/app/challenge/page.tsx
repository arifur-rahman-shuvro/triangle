import Link from "next/link";
import { requireStudent } from "@/lib/auth/session";
import { joinChallenge } from "@/lib/student/actions";
import { btn, input, Flash } from "@/components/admin/Flash";

export const metadata = { title: "বন্ধুকে চ্যালেঞ্জ" };
type Row = { alias: string; me: boolean; total: number; correct: number | null };

export default async function Challenge({ searchParams }: { searchParams: Promise<{ code?: string; error?: string }> }) {
  const sp = await searchParams;
  const { supabase } = await requireStudent();
  const code = /^[0-9A-F]{8}$/.test(sp.code ?? "") ? sp.code! : null;
  const { data } = code ? await supabase.rpc("challenge_board", { _code: code }) : { data: null };
  const rows = data as Row[] | null;
  return (
    <main className="space-y-4 px-5 py-4">
      <h1 className="text-2xl font-bold">বন্ধুকে চ্যালেঞ্জ</h1>
      <Flash error={sp.error} />
      <p className="text-sm text-muted">কোনো অনুশীলন শেষ করে ফলাফলের পাতা থেকে কোড বানান। বন্ধু কোড দিলে একই প্রশ্ন পাবে। নাম বা বার্তা দেখানো হয় না; কোড ১৪ দিন চলে।</p>
      <form action={joinChallenge} className="space-y-2 text-sm">
        <label className="block">বন্ধুর কোড<input name="code" required maxLength={8} autoCapitalize="characters" className={`${input} mt-1 uppercase`} /></label>
        <button className={btn}>চ্যালেঞ্জ নিন</button>
      </form>
      {code && rows && (
        <section className="rounded-[var(--radius-card)] border border-line bg-surface p-4 text-sm">
          <h2 className="font-semibold">কোড <span className="font-mono">{code}</span></h2>
          <ul className="divide-y divide-line">{rows.map((r) => (
            <li key={r.alias} className={`flex justify-between py-2 ${r.me ? "font-semibold text-brand" : ""}`}><span>{r.alias}{r.me && " (আপনি)"}</span><span>{r.correct === null ? "চলছে" : `${r.correct}/${r.total}`}</span></li>))}</ul>
          <Link href={`/app/challenge?code=${code}`} className="underline">হালনাগাদ করুন</Link>
        </section>
      )}
    </main>
  );
}
