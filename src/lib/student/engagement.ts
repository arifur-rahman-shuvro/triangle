"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireStudent } from "@/lib/auth/session";

const uuid = z.string().uuid();

export async function startDaily() {
  const { supabase } = await requireStudent();
  const { data, error } = await supabase.rpc("start_daily_challenge");
  if (error || !data) redirect("/app/practice?error=" + encodeURIComponent(
    error?.message === "exam_in_progress" ? "মক পরীক্ষা চলছে। আগে সেটি শেষ করুন।" : "আজকের চ্যালেঞ্জের জন্য এখনো প্রশ্ন প্রকাশিত হয়নি।"));
  redirect(`/app/practice/${data}`);
}

export async function setLeaderboard(formData: FormData) {
  const { supabase } = await requireStudent();
  await supabase.rpc("set_leaderboard_visible", { _visible: formData.get("visible") === "true" });
  revalidatePath("/app/rewards");
}

export async function downloadPack(chapter: string) {
  const { supabase, user } = await requireStudent();
  if (!uuid.safeParse(chapter).success) return { error: "অধ্যায় সঠিক নয়" };
  const { data, error } = await supabase.rpc("get_offline_pack", { _chapter: chapter });
  if (error || !data) return { error: error?.message === "exam_in_progress" ? "মক পরীক্ষা চলাকালে ডাউনলোড করা যায় না।" : "ডাউনলোড করা যায়নি।" };
  return { owner: user.id, pack: data as { chapter_id: string; name: string; number: number; subject: string; questions: unknown[] } };
}

const items = z.array(z.object({ run_id: uuid, question_id: uuid, label: z.number().int().min(1).max(6), answered_at: z.string().datetime() })).max(200);

/** `owner` is who answered offline; answers are never credited to a different signed-in account. */
export async function syncOffline(owner: string, batch: unknown) {
  const { supabase, user } = await requireStudent();
  if (owner !== user.id) return { error: "other_user" };
  const p = items.safeParse(batch);
  if (!p.success) return { error: "invalid" };
  const { error } = await supabase.rpc("sync_offline_answers", { _items: p.data });
  return error ? { error: error.message } : { ok: true };
}
