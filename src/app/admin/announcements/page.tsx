import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireRole } from "@/lib/auth/session";
import { Flash, input, btn, btnGhost } from "@/components/admin/Flash";

export const metadata = { title: "ঘোষণা" };
const ROLES = ["super_admin", "academic_admin", "support"] as const;
const back = (k: "ok" | "error", m: string): never => redirect(`/admin/announcements?${k}=${encodeURIComponent(m)}`);

async function publish(formData: FormData) {
  "use server";
  const { supabase, user } = await requireRole([...ROLES]);
  const p = z.object({ title: z.string().trim().min(3).max(120), body: z.string().trim().min(1).max(1500), track: z.enum(["", "ssc", "hsc"]), days: z.coerce.number().int().min(1).max(90) })
    .safeParse(Object.fromEntries(formData));
  if (!p.success) back("error", "শিরোনাম (৩+ অক্ষর) ও বিবরণ দিন");
  const d = p.data!;
  const { error } = await supabase.from("announcements").insert({ title: d.title, body: d.body, track: d.track || null, created_by: user.id,
    expires_at: new Date(Date.now() + d.days * 86_400_000).toISOString() });
  if (error) back("error", error.message);
  revalidatePath("/app"); back("ok", "প্রকাশিত হয়েছে");
}

async function expire(formData: FormData) {
  "use server";
  const { supabase } = await requireRole([...ROLES]);
  const id = z.string().uuid().safeParse(formData.get("id"));
  if (!id.success) back("error", "তথ্য সঠিক নয়");
  const { error } = await supabase.from("announcements").update({ expires_at: new Date().toISOString() }).eq("id", id.data!);
  if (error) back("error", error.message);
  revalidatePath("/app"); back("ok", "সরানো হয়েছে");
}

export default async function AnnouncementsPage({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string }> }) {
  const sp = await searchParams;
  const { supabase } = await requireRole([...ROLES]);
  const { data } = await supabase.from("announcements").select("id,title,body,track,published_at,expires_at").order("published_at", { ascending: false }).limit(30);
  return (
    <main className="space-y-6">
      <h1 className="text-2xl font-bold">ঘোষণা</h1>
      <Flash error={sp.error} ok={sp.ok} />
      <form action={publish} className="space-y-3 rounded-[var(--radius-card)] border border-line bg-surface p-4 text-sm">
        <input name="title" required minLength={3} maxLength={120} placeholder="শিরোনাম" className={input} />
        <textarea name="body" required maxLength={1500} rows={3} placeholder="বিবরণ" className="w-full rounded-xl border border-line bg-surface p-3" />
        <div className="grid grid-cols-2 gap-3">
          <label>কার জন্য<select name="track" className={`${input} mt-1`}><option value="">সবাই</option><option value="ssc">SSC</option><option value="hsc">HSC</option></select></label>
          <label>কত দিন দেখাবে<input name="days" type="number" min={1} max={90} defaultValue={7} className={`${input} mt-1`} /></label>
        </div>
        <button className={btn}>প্রকাশ করুন</button>
      </form>
      {data?.map((a) => (
        <article key={a.id} className="space-y-1 rounded-[var(--radius-card)] border border-line bg-surface p-4 text-sm">
          <p className="font-semibold">{a.title} <span className="font-normal text-muted">· {a.track?.toUpperCase() ?? "সবাই"}</span></p>
          <p className="whitespace-pre-wrap">{a.body}</p>
          <form action={expire}><input type="hidden" name="id" value={a.id} /><button className={btnGhost}>সরান</button></form>
        </article>))}
    </main>
  );
}
