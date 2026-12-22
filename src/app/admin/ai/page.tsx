import { requireRole } from "@/lib/auth/session";

export const metadata = { title: "এআই নিয়ন্ত্রণ" };

export default async function AiPage() {
  const { supabase } = await requireRole(["super_admin"]);
  const { data } = await supabase.from("ai_features").select("key,label_bn,description_bn,enabled,monthly_budget_usd").order("key");
  return (
    <main className="space-y-4">
      <h1 className="text-2xl font-bold">এআই নিয়ন্ত্রণ কেন্দ্র</h1>
      <p className="rounded-xl bg-surface-2 p-4 text-sm">কোনো AI সেবা যুক্ত নেই এবং কোনো খরচ হচ্ছে না। সব ফিচার ডাটাবেস পর্যায়েই বন্ধ। অ্যাপের সব কাজ AI ছাড়াই চলে।</p>
      {data?.map((f) => (
        <article key={f.key} className="rounded-[var(--radius-card)] border border-line bg-surface p-4 text-sm">
          <p className="font-semibold">{f.label_bn} <span className="text-muted">· বন্ধ · বাজেট ${Number(f.monthly_budget_usd).toFixed(2)}</span></p>
          <p className="text-muted">{f.description_bn}</p>
        </article>))}
    </main>
  );
}
