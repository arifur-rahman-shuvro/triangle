import Link from "next/link";
import { requireRole } from "@/lib/auth/session";

export const metadata = { title: "প্রশ্নের মান" };
type Row = { id: string; stem_bn: string; total: number; percent: number; correct_label: number; suspect: boolean; dist: Record<string, number> };
const LABEL = ["", "ক", "খ", "গ", "ঘ", "ঙ", "চ"];

export default async function Quality() {
  const { supabase } = await requireRole(["super_admin", "academic_admin", "reviewer"]);
  const { data, error } = await supabase.rpc("admin_question_quality", { _min: 20 });
  const rows = (data ?? []) as Row[];
  return (
    <main className="space-y-4">
      <h1 className="text-2xl font-bold">প্রশ্নের মান</h1>
      <p className="text-sm text-muted">শুধু যেসব প্রশ্নে অন্তত ২০ জন শিক্ষার্থীর প্রথম উত্তর আছে। “চাবি দেখুন” মানে একটি ভুল বিকল্প সঠিকটির চেয়ে বেশি বাছা হয়েছে; এটি ইঙ্গিত, প্রমাণ নয়।</p>
      {error ? <p className="text-sm text-danger">তথ্য আনা যায়নি।</p> : rows.length === 0 ? <p className="text-sm text-muted">এখনো কোনো প্রশ্নে যথেষ্ট উত্তর জমেনি।</p> : (
        <ul className="space-y-2 text-sm">{rows.map((r) => (
          <li key={r.id} className="rounded-xl border border-line bg-surface p-3">
            <Link href={`/admin/questions/${r.id}`} className="font-medium underline">{r.stem_bn.slice(0, 140)}</Link>
            <p>{r.total} জনের {r.percent}% সঠিক{r.suspect && <b className="ml-2 text-danger">চাবি দেখুন</b>}{!r.suspect && r.percent < 25 && <b className="ml-2 text-amber">খুব কঠিন/অস্পষ্ট হতে পারে</b>}{r.percent > 95 && <span className="ml-2 text-muted">খুব সহজ</span>}</p>
            <p className="text-muted">{Object.entries(r.dist).map(([l, n]) => `${LABEL[Number(l)]}${Number(l) === r.correct_label ? "✔" : ""}: ${n}`).join(" · ")}</p>
          </li>))}</ul>
      )}
    </main>
  );
}
