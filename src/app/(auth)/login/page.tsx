import Link from "next/link";
import { AuthForm } from "@/components/ui/AuthForm";
import { login } from "@/lib/auth/actions";

export const metadata = { title: "লগইন" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <>
      <h1 className="mb-4 text-xl font-bold">লগইন</h1>
      {error === "suspended" && (
        <p role="alert" className="mb-4 text-sm text-danger">এই অ্যাকাউন্টটি সাময়িকভাবে বন্ধ আছে।</p>
      )}
      <AuthForm
        action={login}
        submitLabel="লগইন করুন"
        fields={[
          { name: "email", label: "ইমেইল", type: "email", autoComplete: "email" },
          { name: "password", label: "পাসওয়ার্ড", type: "password", autoComplete: "current-password" },
        ]}
      />
      <p className="mt-5 text-sm text-muted">
        নতুন? <Link className="font-medium text-brand underline" href="/register">অ্যাকাউন্ট খুলুন</Link>
      </p>
    </>
  );
}
