import Link from "next/link";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireStudent } from "@/lib/auth/session";
import { setAccountDeletion } from "@/lib/system/actions";
import { logout } from "@/lib/auth/actions";
import { Flash, input, btn, btnGhost } from "@/components/admin/Flash";

export const metadata = { title: "প্রোফাইল" };

async function save(formData: FormData) {
  "use server";
  const { supabase, user } = await requireStudent();
  const p = z.object({ display_name: z.string().trim().min(1).max(40), daily_goal: z.union([z.literal(""), z.coerce.number().int().min(1).max(500)]) })
    .safeParse(Object.fromEntries(formData));
  if (!p.success) redirect("/app/profile?error=" + encodeURIComponent("নাম (১–৪০ অক্ষর) ও লক্ষ্য (১–৫০০) দিন"));
  const { error } = await supabase.from("profiles").update({ display_name: p.data.display_name, daily_goal: p.data.daily_goal || null }).eq("id", user.id);
  revalidatePath("/app");
  redirect("/app/profile?" + (error ? "error=" + encodeURIComponent("সংরক্ষণ হয়নি") : "ok=" + encodeURIComponent("সংরক্ষিত হয়েছে")));
}

export default async function ProfilePage({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string }> }) {
  const sp = await searchParams;
  const { supabase, profile, user } = await requireStudent();
  const { data: deletion } = await supabase.from("account_deletion_requests").select("requested_at").maybeSingle();
  return (
    <main className="space-y-5 px-5 py-4">
      <h1 className="text-2xl font-bold">প্রোফাইল</h1>
      <Flash error={sp.error} ok={sp.ok} />
      <p className="text-sm text-muted">{user.email}</p>
      <form action={save} className="space-y-3 text-sm">
        <label className="block">নাম<input name="display_name" defaultValue={profile.display_name} required maxLength={40} className={`${input} mt-1`} /></label>
        <label className="block">দৈনিক লক্ষ্য (প্রশ্ন, ঐচ্ছিক)<input name="daily_goal" type="number" min={1} max={500} defaultValue={profile.daily_goal ?? ""} className={`${input} mt-1`} /></label>
        <button className={btn}>সংরক্ষণ</button>
      </form>
      <div className="flex flex-wrap gap-4 text-sm">
        <Link href="/app/onboarding?edit=1" className="underline">স্তর/শ্রেণি/বোর্ড বদলান</Link>
        <Link href="/update-password" className="underline">পাসওয়ার্ড বদলান</Link>
      </div>
      <section className="space-y-2 rounded-[var(--radius-card)] border border-line p-4 text-sm">
        <h2 className="font-semibold">অ্যাকাউন্ট মোছা</h2>
        <p className="text-muted">{deletion ? "অনুরোধ জমা আছে। ৭ দিন পর স্থায়ীভাবে মোছা হতে পারে; তার আগে বাতিল করতে পারেন।" : "অনুরোধ করলে ৭ দিন পর অ্যাকাউন্ট ও সব অগ্রগতি স্থায়ীভাবে মোছা হবে।"}</p>
        <form action={setAccountDeletion}><input type="hidden" name="requested" value={deletion ? "false" : "true"} />
          <button className={btnGhost}>{deletion ? "অনুরোধ বাতিল করুন" : "মোছার অনুরোধ করুন"}</button></form>
      </section>
      <p className="flex gap-4 text-sm"><Link href="/privacy" className="underline">গোপনীয়তা</Link><Link href="/terms" className="underline">শর্তাবলি</Link></p>
      <form action={logout}><button className={btnGhost}>লগআউট</button></form>
    </main>
  );
}
