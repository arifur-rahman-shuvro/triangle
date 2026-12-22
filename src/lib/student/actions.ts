"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireStudent, requireRole } from "@/lib/auth/session";

const uuid = z.string().uuid();
const MSG: Record<string, string> = {
  exam_in_progress: "আপনার একটি মক পরীক্ষা চলছে। পরীক্ষা জমা দেওয়ার পর অনুশীলন করা যাবে।",
  no_questions: "এই বিভাগে এখনো প্রকাশিত প্রশ্ন নেই। অন্য অধ্যায় বা মোড বেছে নিন।",
  rate_limited: "আজকের রিপোর্টের সীমা শেষ। কাল আবার চেষ্টা করুন।",
  already_reported: "এই প্রশ্নে আপনার একটি রিপোর্ট ইতিমধ্যে খোলা আছে।",
};
const friendly = (m: string) => MSG[m] ?? "কিছু একটা ঠিক হয়নি। আবার চেষ্টা করুন।";

export async function startPractice(formData: FormData) {
  const { supabase } = await requireStudent();
  const scope = String(formData.get("scope") ?? "quick");
  const count = z.coerce.number().int().min(1).max(50).catch(10).parse(formData.get("count"));
  const feedback = formData.get("feedback") === "end" ? "end" : "instant";
  let args: Record<string, unknown> = { _mode: "quick", _count: count, _feedback: feedback };
  if (scope === "wrong" || scope === "bookmarks") args._mode = scope;
  else if (scope.startsWith("chapter:")) {
    const id = uuid.safeParse(scope.slice(8));
    if (!id.success) redirect("/app/practice?error=" + encodeURIComponent("অধ্যায় সঠিক নয়"));
    args = { ...args, _mode: "chapter", _chapter: id.data };
  } else if (scope.startsWith("topic:")) {
    const id = uuid.safeParse(scope.slice(6));
    if (!id.success) redirect("/app/practice?error=" + encodeURIComponent("টপিক সঠিক নয়"));
    args = { ...args, _mode: "topic", _topic: id.data };
  }
  const difficulty = Number(formData.get("difficulty"));
  if ([1, 2, 3].includes(difficulty)) args._difficulty = difficulty;
  const board = uuid.safeParse(formData.get("board"));
  if (board.success) args._board = board.data;
  const year = Number(formData.get("year"));
  if (Number.isInteger(year) && year > 1990 && year < 2100) args._year = year;
  const { data, error } = await supabase.rpc("start_practice_session", args);
  if (error || !data) redirect("/app/practice?error=" + encodeURIComponent(friendly(error?.message ?? "")));
  redirect(`/app/practice/${data}`);
}

export async function startRevision() {
  const { supabase } = await requireStudent();
  const { data, error } = await supabase.rpc("start_revision", { _count: 20 });
  if (error || !data) redirect("/app/progress?error=" + encodeURIComponent(friendly(error?.message ?? "")));
  redirect(`/app/practice/${data}`);
}

export async function revealQuestion(question: string, label: number) {
  const { supabase } = await requireStudent();
  if (!uuid.safeParse(question).success) return { error: "তথ্য সঠিক নয়" };
  const { data, error } = await supabase.rpc("reveal_question", { _id: question, _label: label });
  if (error) return { error: friendly(error.message) };
  return { data: data as { correct_label: number; explanation: string | null; rationales: Record<string, string> | null } };
}

export async function submitAnswer(session: string, question: string, label: number, timeMs: number) {
  const { supabase } = await requireStudent();
  if (!uuid.safeParse(session).success || !uuid.safeParse(question).success) return { error: "invalid" as const };
  const { data, error } = await supabase.rpc("submit_practice_answer", {
    _session: session, _question: question, _label: label, _time_ms: Math.max(0, Math.min(Math.round(timeMs), 3_600_000)),
  });
  if (error) return { error: error.message };
  return { data: data as { selected: number; correct?: boolean; correct_label?: number; explanation?: string | null; rationales?: Record<string, string> } };
}

export async function finishSession(session: string) {
  const { supabase } = await requireStudent();
  if (!uuid.safeParse(session).success) redirect("/app/practice");
  const { error } = await supabase.rpc("complete_practice_session", { _id: session });
  if (error) redirect("/app/practice?error=" + encodeURIComponent(friendly(error.message)));
  revalidatePath("/app");
  redirect(`/app/practice/${session}/result`);
}

export async function toggleBookmark(question: string, on: boolean) {
  const { supabase, user } = await requireStudent();
  if (!uuid.safeParse(question).success) return { error: "invalid" };
  const r = on
    ? await supabase.from("bookmarks").upsert({ user_id: user.id, question_id: question }, { onConflict: "user_id,question_id", ignoreDuplicates: true })
    : await supabase.from("bookmarks").delete().eq("user_id", user.id).eq("question_id", question);
  return r.error ? { error: r.error.message } : { ok: true };
}

const reportSchema = z.object({
  question: uuid, reason: z.enum(["wrong_answer", "typo", "unclear", "out_of_syllabus", "other"]), note: z.string().trim().max(500).optional(),
});
export async function reportQuestion(input: unknown) {
  const { supabase } = await requireStudent();
  const p = reportSchema.safeParse(input);
  if (!p.success) return { error: "তথ্য সঠিক নয়" };
  const { error } = await supabase.rpc("report_question", { _question: p.data.question, _reason: p.data.reason, _note: p.data.note || null });
  return error ? { error: friendly(error.message) } : { ok: true };
}

export async function resolveReport(formData: FormData) {
  const { supabase } = await requireRole(["super_admin", "academic_admin", "question_editor", "reviewer", "support"]);
  const id = uuid.safeParse(formData.get("id"));
  const status = z.enum(["resolved", "dismissed"]).safeParse(formData.get("status"));
  if (!id.success || !status.success) redirect("/admin/reports?error=" + encodeURIComponent("তথ্য সঠিক নয়"));
  const note = String(formData.get("note") ?? "").slice(0, 500) || null;
  const { error } = await supabase.rpc("resolve_report", { _id: id.data, _status: status.data, _note: note });
  redirect("/admin/reports?" + (error ? "error=" + encodeURIComponent(error.message) : "ok=" + encodeURIComponent("হালনাগাদ হয়েছে")));
}

export async function joinChallenge(fd: FormData) {
  const { supabase } = await requireStudent();
  const code = String(fd.get("code") ?? "").trim().toUpperCase();
  const { data, error } = /^[0-9A-F]{8}$/.test(code) ? await supabase.rpc("join_challenge", { _code: code }) : { data: null, error: null };
  if (error || !data) redirect("/app/challenge?error=" + encodeURIComponent(error?.message === "exam_in_progress" ? "আগে চলমান পরীক্ষাটি শেষ করুন।" : "কোডটি পাওয়া যায়নি, মেয়াদ শেষ, বা অন্য স্তরের।"));
  redirect(`/app/practice/${data}`);
}

export async function createChallenge(session: string) {
  const { supabase } = await requireStudent();
  const { data, error } = await supabase.rpc("create_challenge", { _session: session });
  if (error || !data) redirect("/app/challenge?error=" + encodeURIComponent(error?.message === "too_short" ? "কমপক্ষে ৫টি প্রশ্নের অনুশীলন দরকার।" : "কোড বানানো যায়নি।"));
  redirect(`/app/challenge?code=${data}`);
}

export async function saveConfidence(session: string, question: string, sure: boolean) {
  const { supabase, user } = await requireStudent();
  await supabase.from("answer_confidence").upsert({ session_id: session, question_id: question, user_id: user.id, sure });
}

export async function saveMistakeReason(question: string, reason: string) {
  const { supabase, user } = await requireStudent();
  if (!["concept", "memory", "careless", "misread"].includes(reason)) return { error: true };
  const { error } = await supabase.from("mistake_reasons").upsert({ user_id: user.id, question_id: question, reason, updated_at: new Date().toISOString() });
  return { error: !!error };
}
