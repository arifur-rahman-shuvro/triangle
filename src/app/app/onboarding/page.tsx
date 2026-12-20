import { redirect } from "next/navigation";
import { requireStudent } from "@/lib/auth/session";
import { OnboardingForm } from "./OnboardingForm";

export const metadata = { title: "প্রোফাইল সেটআপ" };

export default async function OnboardingPage() {
  const { profile } = await requireStudent();
  if (profile.onboarded) redirect("/app");
  return (
    <main className="mx-auto max-w-md px-5 py-8">
      <h1 className="text-2xl font-bold">স্বাগতম, {profile.display_name}</h1>
      <p className="mb-6 mt-1 text-muted">আপনার পড়ার ট্র্যাক বেছে নিন। পরে প্রোফাইল থেকে বদলানো যাবে।</p>
      <OnboardingForm />
    </main>
  );
}
