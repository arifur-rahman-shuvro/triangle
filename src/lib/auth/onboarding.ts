"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "./session";
import type { FormState } from "./actions";
import { BOARDS, GROUPS } from "@/lib/reference";

const schema = z.object({
  track: z.enum(["ssc", "hsc"]),
  class_level: z.coerce.number().int().min(9).max(12),
  group_name: z.enum(GROUPS),
  board: z.enum(BOARDS),
  exam_year: z.coerce.number().int().min(2025).max(2100),
  daily_goal: z.preprocess((v) => (v === "" || v == null ? null : Number(v)), z.number().int().min(1).max(500).nullable()),
}).refine((d) => (d.track === "ssc" ? d.class_level <= 10 : d.class_level >= 11), {
  message: "শ্রেণি ও পরীক্ষার ধরন মিলছে না",
});

export async function saveOnboarding(_: FormState, form: FormData): Promise<FormState> {
  const parsed = schema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "তথ্য সঠিক নয়" };
  const { supabase, user } = await requireUser();
  const { error } = await supabase
    .from("profiles")
    .update({ ...parsed.data, onboarded: true })
    .eq("id", user.id);
  if (error) return { error: "সংরক্ষণ করা যায়নি, আবার চেষ্টা করুন" };
  redirect("/app");
}
