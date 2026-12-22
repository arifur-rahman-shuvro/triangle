import Link from "next/link";
import { AuthForm } from "@/components/ui/AuthForm";
import { requestPasswordReset } from "@/lib/auth/actions";

export const metadata = { title: "পাসওয়ার্ড রিসেট" };

export default function ForgotPasswordPage() {
  return (
    <>
      <h1 className="mb-4 text-xl font-bold">পাসওয়ার্ড রিসেট</h1>
      <AuthForm action={requestPasswordReset} submitLabel="রিসেট লিঙ্ক পাঠান" fields={[{ name: "email", label: "ইমেইল", type: "email", autoComplete: "email" }]} />
      <p className="mt-4 text-sm text-muted">যে ব্রাউজারে অনুরোধ করছেন, ইমেইলের লিঙ্কটি সেখানেই খুলুন।</p>
      <p className="mt-3 text-sm"><Link className="text-brand underline" href="/login">লগইনে ফিরুন</Link></p>
    </>
  );
}
