"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

export type FormState = { error?: string; message?: string };

const credentials = z.object({
  email: z.string().trim().toLowerCase().email("সঠিক ইমেইল দিন"),
  password: z.string().min(8, "পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে").max(72),
});

export async function login(_: FormState, form: FormData): Promise<FormState> {
  const parsed = credentials.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return { error: "ইমেইল বা পাসওয়ার্ড সঠিক নয়" };
  redirect("/app");
}

export async function register(_: FormState, form: FormData): Promise<FormState> {
  const raw = Object.fromEntries(form);
  const parsed = credentials
    .extend({ display_name: z.string().trim().min(1, "নাম দিন").max(40) })
    .safeParse(raw);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: { data: { display_name: parsed.data.display_name } },
  });
  if (error) return { error: "অ্যাকাউন্ট তৈরি করা যায়নি। ইমেইলটি আগে ব্যবহার হয়ে থাকতে পারে।" };
  if (!data.session) {
    return { message: "আপনার ইমেইলে একটি নিশ্চিতকরণ লিঙ্ক পাঠানো হয়েছে। লিঙ্কে ক্লিক করে লগইন করুন।" };
  }
  redirect("/app/onboarding");
}

export async function logout() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

export async function requestPasswordReset(_: FormState, form: FormData): Promise<FormState> {
  const email = z.string().trim().email().safeParse(form.get("email"));
  if (!email.success) return { error: "সঠিক ইমেইল দিন" };
  const supabase = await createClient();
  await supabase.auth.resetPasswordForEmail(email.data);
  // Same message either way: do not reveal which emails exist.
  return { message: "ইমেইলটি নিবন্ধিত থাকলে পাসওয়ার্ড রিসেটের লিঙ্ক পাঠানো হয়েছে।" };
}
