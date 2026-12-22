"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireRole, requireStudent } from "@/lib/auth/session";

export async function logClientError(path: string, message: string) {
  const supabase = await createClient();
  await supabase.rpc("log_client_error", { _path: String(path).slice(0, 200), _message: String(message).slice(0, 500) });
}

export async function setAccountDeletion(formData: FormData) {
  const { supabase } = await requireStudent();
  const { error } = await supabase.rpc("set_account_deletion", { _requested: formData.get("requested") === "true" });
  const msg = error ? (error.message === "staff_account" ? "স্টাফ অ্যাকাউন্ট এভাবে মোছা যায় না।" : "অনুরোধ নেওয়া যায়নি।") : "হালনাগাদ হয়েছে";
  redirect(`/app/profile?${error ? "error" : "ok"}=${encodeURIComponent(msg)}`);
}

export async function deleteAccount(formData: FormData) {
  const { supabase } = await requireRole(["super_admin"]);
  const id = z.string().uuid().safeParse(formData.get("id"));
  if (!id.success || formData.get("confirm") !== "yes") redirect("/admin/students?error=" + encodeURIComponent("নিশ্চিত করার বাক্সে টিক দিন"));
  const { error } = await supabase.rpc("admin_delete_account", { _id: id.data });
  redirect("/admin/students?" + (error ? "error=" + encodeURIComponent("মোছা যায়নি: " + error.message) : "ok=" + encodeURIComponent("অ্যাকাউন্ট স্থায়ীভাবে মোছা হয়েছে")));
}
