"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireRole, STAFF_ROLES } from "@/lib/auth/session";

const CURRICULUM = ["super_admin", "academic_admin"] as const;
const EDITORS = ["super_admin", "academic_admin", "question_editor"] as const;

const flash = (path: string, msg: string, kind: "error" | "ok" = "error"): never =>
  redirect(`${path}${path.includes("?") ? "&" : "?"}${kind}=${encodeURIComponent(msg)}`);

const text = (max = 200) => z.string().trim().min(1, "ঘরটি খালি রাখা যাবে না").max(max);
const uuid = z.string().uuid();
const track = z.enum(["ssc", "hsc"]);

function parse<T>(schema: z.ZodType<T>, data: unknown, back: string): T {
  const r = schema.safeParse(data);
  if (!r.success) flash(back, r.error.issues[0]?.message ?? "তথ্য সঠিক নয়");
  return r.data as T;
}

async function run(back: string, roles: readonly string[], fn: (sb: Awaited<ReturnType<typeof requireRole>>["supabase"]) => PromiseLike<{ error: { message: string } | null }>, okMsg: string) {
  const { supabase } = await requireRole([...roles] as never);
  const { error } = await fn(supabase);
  if (error) flash(back, error.message);
  revalidatePath("/admin", "layout");
  flash(back, okMsg, "ok");
}

export async function createBoard(form: FormData) {
  const back = "/admin/curriculum";
  const d = parse(z.object({ name_bn: text(60) }), Object.fromEntries(form), back);
  await run(back, CURRICULUM, (sb) => sb.from("boards").insert(d), "বোর্ড যোগ হয়েছে");
}

export async function createSubject(form: FormData) {
  const back = "/admin/curriculum";
  const d = parse(z.object({ track, name_bn: text(80) }), Object.fromEntries(form), back);
  await run(back, CURRICULUM, (sb) => sb.from("subjects").insert(d), "বিষয় যোগ হয়েছে");
}

export async function createPaper(form: FormData) {
  const back = "/admin/curriculum";
  const d = parse(z.object({ subject_id: uuid, name_bn: text(60) }), Object.fromEntries(form), back);
  await run(back, CURRICULUM, (sb) => sb.from("papers").insert(d), "পত্র যোগ হয়েছে");
}

export async function createVersion(form: FormData) {
  const back = "/admin/curriculum";
  const d = parse(z.object({
    track, label: text(80),
    academic_year: z.coerce.number().int().min(2020).max(2100),
    source_title: z.string().trim().max(200).optional(),
    source_url: z.union([z.literal(""), z.string().trim().url("সূত্রের লিংক সঠিক নয়")]).optional(),
  }), Object.fromEntries(form), back);
  const { supabase, user } = await requireRole([...CURRICULUM]);
  const { error } = await supabase.from("syllabus_versions").insert({
    ...d, source_title: d.source_title || null, source_url: d.source_url || null, created_by: user.id,
  });
  if (error) flash(back, error.message);
  revalidatePath("/admin/curriculum");
  flash(back, "সিলেবাস সংস্করণ (ড্রাফ্ট) তৈরি হয়েছে", "ok");
}

export async function addChapter(form: FormData) {
  const v = String(form.get("syllabus_version_id"));
  const back = `/admin/curriculum/${v}`;
  const d = parse(z.object({
    syllabus_version_id: uuid, subject_id: uuid,
    paper_id: z.string().optional().transform((s) => (s ? s : null)),
    number: z.coerce.number().int().min(1), name_bn: text(200),
  }), Object.fromEntries(form), back);
  await run(back, CURRICULUM, (sb) => sb.from("chapters").insert({ ...d, sort: d.number }), "অধ্যায় যোগ হয়েছে");
}

export async function addTopic(form: FormData) {
  const v = String(form.get("version_id"));
  const back = `/admin/curriculum/${v}`;
  const d = parse(z.object({ chapter_id: uuid, name_bn: text(200) }), Object.fromEntries(form), back);
  await run(back, CURRICULUM, (sb) => sb.from("topics").insert(d), "টপিক যোগ হয়েছে");
}

export async function setVerified(form: FormData) {
  const id = String(form.get("id"));
  const back = `/admin/curriculum/${id}`;
  const verified = form.get("verified") === "true";
  await run(back, CURRICULUM, (sb) => sb.from("syllabus_versions").update({ verified }).eq("id", id),
    verified ? "অফিসিয়াল সূত্রের সাথে যাচাইকৃত হিসেবে চিহ্নিত" : "যাচাই চিহ্ন সরানো হয়েছে");
}

export async function publishVersion(form: FormData) {
  const id = String(form.get("id"));
  const back = `/admin/curriculum/${id}`;
  await run(back, CURRICULUM, (sb) => sb.rpc("publish_syllabus_version", { _id: id }), "সংস্করণ প্রকাশিত হয়েছে");
}

export async function cloneVersion(form: FormData) {
  const id = String(form.get("id"));
  const back = `/admin/curriculum/${id}`;
  const d = parse(z.object({ label: text(80), year: z.coerce.number().int().min(2020).max(2100) }), Object.fromEntries(form), back);
  const { supabase } = await requireRole([...CURRICULUM]);
  const { data, error } = await supabase.rpc("clone_syllabus_version", { _src: id, _label: d.label, _year: d.year });
  if (error) flash(back, error.message);
  revalidatePath("/admin/curriculum");
  redirect(`/admin/curriculum/${data}?ok=${encodeURIComponent("নতুন ড্রাফ্ট সংস্করণ তৈরি হয়েছে")}`);
}

const questionSchema = z.object({
  id: z.string().optional(),
  chapter_id: uuid,
  topic_id: z.string().optional(),
  stem_bn: z.string().trim().min(3, "প্রশ্ন লিখুন").max(4000),
  difficulty: z.string().optional(),
  stem_image_path: z.string().regex(/^([0-9a-f-]{36}\.(png|jpg|webp))?$/).optional(),
  provenance: z.enum(["board_exact", "board_style", "admin_curated", "adapted", "ai_draft"]),
  source_board_id: z.string().optional(),
  source_year: z.string().optional(),
  source_note: z.string().max(500).optional(),
  correct_label: z.coerce.number().int().min(1).max(6),
  explanation_bn: z.string().max(4000).optional(),
});

export async function saveQuestion(form: FormData) {
  const existing = String(form.get("id") ?? "");
  const back = existing ? `/admin/questions/${existing}` : "/admin/questions/new";
  const d = parse(questionSchema, Object.fromEntries(form), back);
  const options = form.getAll("opt").map(String).map((s) => s.trim());
  const rationales: Record<string, string> = {};
  options.forEach((_, i) => {
    const r = String(form.get(`why_${i + 1}`) ?? "").trim();
    if (r) rationales[String(i + 1)] = r;
  });
  const { supabase } = await requireRole([...EDITORS]);
  const { data, error } = await supabase.rpc("save_question", {
    p: { ...d, id: existing || null, options, rationales },
  });
  if (error) flash(back, error.message);
  revalidatePath("/admin/questions");
  redirect(`/admin/questions/${data}?ok=${encodeURIComponent("প্রশ্ন সংরক্ষিত হয়েছে")}`);
}

export async function transitionQuestion(form: FormData) {
  const id = String(form.get("id"));
  const back = `/admin/questions/${id}`;
  const d = parse(z.object({
    to: z.enum(["draft", "editor_check", "academic_review", "approved", "published", "archived"]),
    note: z.string().max(1000).optional(),
  }), Object.fromEntries(form), back);
  await run(back, STAFF_ROLES, (sb) => sb.rpc("transition_question", { _id: id, _to: d.to, _note: d.note || null }), "অবস্থা বদলানো হয়েছে");
}

export async function rescoreQuestion(formData: FormData) {
  const { supabase } = await requireRole(["super_admin", "academic_admin"]);
  const id = z.string().uuid().safeParse(formData.get("id"));
  if (!id.success || formData.get("confirm") !== "yes") redirect("/admin/questions");
  const { data, error } = await supabase.rpc("admin_rescore_question", { _question: id.data });
  const r = data as { practice: number; exams: number } | null;
  redirect(`/admin/questions/${id.data}?` + (error || !r ? "error=" + encodeURIComponent("হিসাব করা যায়নি") : "ok=" + encodeURIComponent(`বদলেছে: অনুশীলনের ${r.practice}টি উত্তর, ${r.exams}টি পরীক্ষা`)));
}

export async function remapQuestions(form: FormData) {
  const id = String(form.get("id"));
  const back = `/admin/curriculum/${id}`;
  if (!uuid.safeParse(id).success || form.get("confirm") !== "yes") flash("/admin/curriculum", "নিশ্চিত করার বাক্সে টিক দিন");
  const { supabase } = await requireRole([...CURRICULUM]);
  const { data, error } = await supabase.rpc("admin_remap_questions", { _new_version: id });
  if (error) flash(back, "সরানো যায়নি: " + error.message);
  const r = data as { questions: number; rules: number };
  revalidatePath("/admin", "layout");
  flash(back, `${r.questions}টি প্রশ্ন ও ${r.rules}টি পরীক্ষার নিয়ম এই সংস্করণে সরানো হয়েছে`, "ok");
}

export async function addOutcome(form: FormData) {
  const back = `/admin/curriculum/${String(form.get("version_id"))}`;
  const d = parse(z.object({ topic_id: uuid, text_bn: text(500) }), Object.fromEntries(form), back);
  await run(back, CURRICULUM, (sb) => sb.from("learning_outcomes").insert(d), "শিখনফল যোগ হয়েছে");
}

export async function createGroup(form: FormData) {
  const back = "/admin/curriculum";
  const d = parse(z.object({ track, name_bn: text(60) }), Object.fromEntries(form), back);
  await run(back, CURRICULUM, (sb) => sb.from("edu_groups").insert(d), "গ্রুপ যোগ হয়েছে");
}

export async function linkSubjectGroup(form: FormData) {
  const back = "/admin/curriculum";
  const d = parse(z.object({ subject_id: uuid, group_id: uuid }), Object.fromEntries(form), back);
  const { supabase } = await requireRole([...CURRICULUM]);
  const [{ data: s }, { data: g }] = await Promise.all([
    supabase.from("subjects").select("track").eq("id", d.subject_id).maybeSingle(),
    supabase.from("edu_groups").select("track").eq("id", d.group_id).maybeSingle(),
  ]);
  if (!s || s.track !== g?.track) flash(back, "বিষয় ও গ্রুপ একই স্তরের হতে হবে।");
  await run(back, CURRICULUM, (sb) => sb.from("subject_groups").upsert(d), "বিষয়টি গ্রুপে যুক্ত হয়েছে");
}
