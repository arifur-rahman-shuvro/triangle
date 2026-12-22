"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireRole, requireStudent } from "@/lib/auth/session";
import { fromDhakaInput } from "@/lib/time";

const uuid = z.string().uuid();
const EXAM_ROLES = ["super_admin", "academic_admin", "exam_manager"] as const;
const bounce = (path: string, kind: "error" | "ok", msg: string): never => redirect(`${path}?${kind}=${encodeURIComponent(msg)}`);
const ERR: Record<string, string> = {
  only_draft_editable: "প্রকাশিত পরীক্ষা বদলানো যায় না। আর্কাইভ করে নতুন বানান।",
  no_rules: "অন্তত একটি অধ্যায়ে প্রশ্ন সংখ্যা দিন।",
  chapter_track_mismatch: "বেছে নেওয়া অধ্যায় এই স্তরের নয়।",
};
const adminErr = (m: string) => m.startsWith("not_enough_questions") ? `প্রকাশিত প্রশ্ন যথেষ্ট নেই: ${m.split(": ")[1] ?? ""}` : ERR[m] ?? m;

const START_ERR: Record<string, string> = {
  not_open: "পরীক্ষাটি এখনো শুরু হয়নি।", closed: "পরীক্ষার সময় পার হয়ে গেছে।", already_taken: "এই পরীক্ষা একবারই দেওয়া যায়।",
  not_enough_questions: "বেছে নেওয়া অধ্যায়ে কমপক্ষে ৫টি প্রশ্ন দরকার।",
};

const bp = z.object({
  title: z.string().trim().min(3, "শিরোনাম কমপক্ষে ৩ অক্ষর").max(120),
  track: z.enum(["ssc", "hsc"]),
  duration_min: z.coerce.number().int().min(5).max(300),
  marks_per_question: z.coerce.number().min(0.25).max(10),
  negative_fraction: z.coerce.number().min(0).max(1),
  description: z.string().trim().max(600).optional(),
});

export async function saveBlueprint(formData: FormData) {
  const { supabase } = await requireRole([...EXAM_ROLES]);
  const p = bp.safeParse(Object.fromEntries(formData));
  if (!p.success) bounce("/admin/exams", "error", p.error.issues[0]?.message ?? "তথ্য সঠিক নয়");
  const rules: { chapter_id: string; question_count: number }[] = [];
  for (const [k, v] of formData.entries()) {
    if (!k.startsWith("count_")) continue;
    const n = Number(v);
    if (n > 0 && uuid.safeParse(k.slice(6)).success) rules.push({ chapter_id: k.slice(6), question_count: Math.min(100, Math.floor(n)) });
  }
  if (!rules.length) bounce("/admin/exams", "error", ERR.no_rules);
  const { error } = await supabase.rpc("admin_save_blueprint", { p: { ...p.data!, rules } });
  if (error) bounce("/admin/exams", "error", adminErr(error.message));
  bounce("/admin/exams", "ok", "খসড়া সংরক্ষিত হয়েছে। প্রশ্ন যথেষ্ট থাকলে প্রকাশ করুন।");
}

export async function setBlueprintStatus(formData: FormData) {
  const { supabase } = await requireRole([...EXAM_ROLES]);
  const id = uuid.safeParse(formData.get("id")); const to = z.enum(["published", "archived"]).safeParse(formData.get("to"));
  if (!id.success || !to.success) bounce("/admin/exams", "error", "তথ্য সঠিক নয়");
  const { error } = await supabase.rpc("set_blueprint_status", { _id: id.data!, _to: to.data! });
  if (error) bounce("/admin/exams", "error", adminErr(error.message));
  bounce("/admin/exams", "ok", to.data === "published" ? "প্রকাশিত হয়েছে" : "আর্কাইভ হয়েছে");
}

export async function startExam(formData: FormData) {
  const { supabase } = await requireStudent();
  const id = uuid.safeParse(formData.get("id"));
  if (!id.success) redirect("/app/mock");
  const { data, error } = await supabase.rpc("start_exam", { _blueprint: id.data });
  if (error || !data) bounce("/app/mock", "error", START_ERR[error?.message ?? ""] ?? "পরীক্ষা শুরু করা যায়নি। পরে আবার চেষ্টা করুন।");
  redirect(`/app/mock/${data}`);
}

export async function saveExamAnswer(attempt: string, question: string, label: number | null, marked: boolean) {
  const { supabase } = await requireStudent();
  if (!uuid.safeParse(attempt).success || !uuid.safeParse(question).success) return { error: "invalid" };
  const { data, error } = await supabase.rpc("save_exam_answer", { _attempt: attempt, _question: question, _label: label, _marked: marked });
  if (error) return { error: error.message };
  const r = data as { ok: boolean; error?: string; seconds_left?: number };
  if (!r.ok) return { error: r.error ?? "invalid" };
  return { secondsLeft: r.seconds_left ?? 0 };
}

export async function submitExam(attempt: string) {
  const { supabase } = await requireStudent();
  if (!uuid.safeParse(attempt).success) redirect("/app/mock");
  await supabase.rpc("submit_exam", { _id: attempt });
  redirect(`/app/mock/${attempt}`);
}

export async function startCustomExam(formData: FormData) {
  const { supabase } = await requireStudent();
  const chapters = formData.getAll("chapter").map(String).filter((c) => uuid.safeParse(c).success);
  if (!chapters.length) bounce("/app/mock", "error", "অন্তত একটি অধ্যায় বেছে নিন।");
  const { data, error } = await supabase.rpc("start_custom_exam", {
    _chapters: chapters, _count: Number(formData.get("count")), _minutes: Number(formData.get("minutes")), _negative: Number(formData.get("negative")),
  });
  if (error || !data) bounce("/app/mock", "error", START_ERR[error?.message ?? ""] ?? "টেস্ট শুরু করা যায়নি।");
  redirect(`/app/mock/${data}`);
}

export async function setExamSchedule(formData: FormData) {
  const { supabase } = await requireRole([...EXAM_ROLES]);
  const id = uuid.safeParse(formData.get("id"));
  if (!id.success) bounce("/admin/exams", "error", "তথ্য সঠিক নয়");
  const at = (k: string) => fromDhakaInput(String(formData.get(k) ?? ""));
  const opens = at("opens_at"), closes = at("closes_at");
  if (opens && closes && closes <= opens) bounce("/admin/exams", "error", "বন্ধের সময় শুরুর পরে হতে হবে।");
  const { error } = await supabase.rpc("admin_set_exam_schedule", { _id: id.data!, _opens: opens, _closes: closes, _results: at("results_at") });
  if (error) bounce("/admin/exams", "error", adminErr(error.message));
  bounce("/admin/exams", "ok", "সময়সূচি সংরক্ষিত হয়েছে");
}
