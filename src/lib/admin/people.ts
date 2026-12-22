"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireRole, STAFF_ROLES } from "@/lib/auth/session";

const back = (path: string, k: "ok" | "error", m: string): never => redirect(`${path}?${k}=${encodeURIComponent(m)}`);
const ERR: Record<string, string> = {
  cannot_change_staff: "স্টাফ অ্যাকাউন্ট এখান থেকে স্থগিত করা যায় না।",
  user_not_found: "এই ইমেইলে নিশ্চিত করা কোনো অ্যাকাউন্ট নেই। আগে রেজিস্টার ও ইমেইল নিশ্চিত করতে হবে।",
  cannot_remove_own_super_admin: "নিজের super_admin ভূমিকা সরানো যায় না।",
};

export async function setStudentStatus(formData: FormData) {
  const { supabase } = await requireRole(["super_admin", "support"]);
  const p = z.object({ id: z.string().uuid(), status: z.enum(["active", "suspended"]) }).safeParse(Object.fromEntries(formData));
  if (!p.success) back("/admin/students", "error", "তথ্য সঠিক নয়");
  const { error } = await supabase.rpc("admin_set_student_status", { _id: p.data!.id, _status: p.data!.status });
  if (error) back("/admin/students", "error", ERR[error.message] ?? error.message);
  back("/admin/students", "ok", p.data!.status === "suspended" ? "অ্যাকাউন্ট স্থগিত হয়েছে" : "অ্যাকাউন্ট সক্রিয় হয়েছে");
}

export async function setRole(formData: FormData) {
  const { supabase } = await requireRole(["super_admin"]);
  const p = z.object({ email: z.string().trim().email(), role: z.enum(STAFF_ROLES), grant: z.enum(["true", "false"]) }).safeParse(Object.fromEntries(formData));
  if (!p.success) back("/admin/team", "error", "সঠিক ইমেইল ও ভূমিকা দিন");
  const { error } = await supabase.rpc("admin_set_role", { _email: p.data!.email, _role: p.data!.role, _grant: p.data!.grant === "true" });
  if (error) back("/admin/team", "error", ERR[error.message] ?? error.message);
  back("/admin/team", "ok", "ভূমিকা হালনাগাদ হয়েছে");
}

export async function setIndependentReview(formData: FormData) {
  const { supabase } = await requireRole(["super_admin"]);
  const value = formData.get("value") === "true";
  const { error } = await supabase.rpc("set_app_setting", { _key: "review.require_independent", _value: value });
  if (error) back("/admin/team", "error", error.message);
  back("/admin/team", "ok", value ? "স্বাধীন রিভিউ চালু হয়েছে" : "স্বাধীন রিভিউ বন্ধ হয়েছে");
}
