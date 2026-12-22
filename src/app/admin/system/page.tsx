import { requireRole } from "@/lib/auth/session";

export const metadata = { title: "সিস্টেম" };

export default async function System() {
  const { supabase } = await requireRole(["super_admin"]);
  const { data } = await supabase.from("client_errors").select("id,path,message,created_at").order("id", { ascending: false }).limit(50);
  return (
    <main className="space-y-6">
      <h1 className="text-2xl font-bold">সিস্টেম</h1>
      <section className="rounded-[var(--radius-card)] border border-line bg-surface p-4 text-sm">
        <h2 className="font-semibold">কনটেন্ট ব্যাকআপ</h2>
        <p className="mt-1 text-muted">সিলেবাস, প্রশ্ন, উত্তর-চাবি ও পরীক্ষার ব্লুপ্রিন্ট JSON ফাইলে নামান। শিক্ষার্থীর তথ্য ও ছবি এতে নেই। ফাইলটি গোপন রাখুন।</p>
        <a href="/admin/export" download className="mt-2 inline-block font-semibold text-brand underline">ডাউনলোড করুন</a>
      </section>
      <section>
        <h2 className="mb-2 font-semibold">সাম্প্রতিক অ্যাপ ত্রুটি</h2>
        {!data?.length ? <p className="text-sm text-muted">কোনো ত্রুটি নথিভুক্ত হয়নি।</p> : (
          <ul className="space-y-1 text-sm">{data.map((e) => (
            <li key={e.id} className="rounded-xl border border-line bg-surface p-3"><b>{e.path}</b> · {e.message}<span className="block text-xs text-muted">{new Date(e.created_at).toLocaleString("bn-BD", { timeZone: "Asia/Dhaka" })}</span></li>))}</ul>)}
      </section>
    </main>
  );
}
