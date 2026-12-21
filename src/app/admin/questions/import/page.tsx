import Link from "next/link";
import { requireRole } from "@/lib/auth/session";
import { ImportForm } from "@/components/admin/ImportForm";

export const metadata = { title: "JSON ইম্পোর্ট" };

export default async function ImportPage() {
  const { supabase } = await requireRole(["super_admin", "academic_admin", "question_editor"]);
  const { data } = await supabase.from("syllabus_versions").select("id,track,label,status").neq("status", "archived").order("created_at", { ascending: false });
  const versions = (data ?? []).map((v) => ({ id: v.id as string, label: `${(v.track as string).toUpperCase()} · ${v.label} (${v.status === "draft" ? "ড্রাফ্ট" : "প্রকাশিত"})` }));
  return (
    <main className="space-y-4">
      <Link href="/admin/questions" className="text-sm text-muted">← প্রশ্নব্যাংক</Link>
      <h1 className="text-2xl font-bold">JSON বাল্ক ইম্পোর্ট</h1>
      {versions.length
        ? <ImportForm versions={versions} />
        : <p className="rounded-xl border border-dashed border-line p-6 text-sm text-muted">ইম্পোর্টের আগে কারিকুলাম ম্যানেজারে একটি সিলেবাস সংস্করণ ও অধ্যায় তৈরি করুন।</p>}
    </main>
  );
}
