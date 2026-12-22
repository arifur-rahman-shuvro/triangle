import { requireStudent } from "@/lib/auth/session";
import { Downloads } from "./Downloads";

export const metadata = { title: "অফলাইন ডাউনলোড" };
type Overview = { name_bn: string; chapters: { id: string; number: number; name_bn: string; question_count: number }[] }[];

export default async function DownloadsPage() {
  const { supabase, user } = await requireStudent();
  const { data } = await supabase.rpc("syllabus_overview");
  const chapters = ((data ?? []) as Overview).flatMap((s) => s.chapters.filter((c) => c.question_count > 0)
    .map((c) => ({ id: c.id, title: `${s.name_bn} · অধ্যায় ${c.number}: ${c.name_bn}`, count: Math.min(c.question_count, 100) })));
  return (
    <main className="space-y-4 px-5 py-4">
      <h1 className="text-2xl font-bold">অফলাইন অনুশীলন</h1>
      <p className="text-sm text-muted">অধ্যায় ডাউনলোড করলে ইন্টারনেট ছাড়াই অনুশীলন করা যাবে। উত্তরসহ প্রশ্ন এই ডিভাইসে থাকবে, তাই অফলাইনের উত্তরে পয়েন্ট যোগ হয় না। এটি কোনো সময়বাঁধা পরীক্ষা নয়।</p>
      <Downloads owner={user.id} chapters={chapters} />
      <a href="/offline-practice" className="inline-block underline">ডাউনলোড করা প্যাকে অনুশীলন করুন →</a>
    </main>
  );
}
