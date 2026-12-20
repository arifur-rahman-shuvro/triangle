import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type Profile = {
  id: string;
  display_name: string;
  track: "ssc" | "hsc" | null;
  class_level: number | null;
  group_name: string | null;
  board: string | null;
  exam_year: number | null;
  daily_goal: number | null;
  onboarded: boolean;
  status: "active" | "suspended";
};

export const STAFF_ROLES = [
  "super_admin", "academic_admin", "question_editor", "reviewer",
  "exam_manager", "support", "analytics_viewer",
] as const;
export type AppRole = (typeof STAFF_ROLES)[number];

/** Verified user (getUser hits the auth server; never trust getSession on the server). */
export async function requireUser() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  return { supabase, user };
}

export async function requireStudent() {
  const { supabase, user } = await requireUser();
  const { data: profile } = await supabase
    .from("profiles")
    .select("id,display_name,track,class_level,group_name,board,exam_year,daily_goal,onboarded,status")
    .eq("id", user.id)
    .single<Profile>();
  if (!profile) redirect("/login");
  if (profile.status === "suspended") redirect("/login?error=suspended");
  return { supabase, user, profile };
}

/** Server-side RBAC. Role comes from the database, never from the client. */
export async function requireRole(allowed: AppRole[]) {
  const { supabase, user } = await requireUser();
  const { data } = await supabase.from("user_roles").select("role").eq("user_id", user.id);
  const roles = (data ?? []).map((r) => r.role as AppRole);
  if (!roles.some((r) => allowed.includes(r))) redirect("/app");
  return { supabase, user, roles };
}
