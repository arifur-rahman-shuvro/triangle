import Link from "next/link";
import { AuthForm } from "@/components/ui/AuthForm";
import { register } from "@/lib/auth/actions";

export const metadata = { title: "অ্যাকাউন্ট খুলুন" };

export default function RegisterPage() {
  return (
    <>
      <h1 className="mb-4 text-xl font-bold">অ্যাকাউন্ট খুলুন</h1>
      <AuthForm
        action={register}
        submitLabel="নিবন্ধন করুন"
        fields={[
          { name: "display_name", label: "ডাকনাম (লিডারবোর্ডে এটিই দেখা যাবে)", autoComplete: "nickname" },
          { name: "email", label: "ইমেইল", type: "email", autoComplete: "email" },
          { name: "password", label: "পাসওয়ার্ড (কমপক্ষে ৮ অক্ষর)", type: "password", autoComplete: "new-password" },
        ]}
      />
      <p className="mt-5 text-sm text-muted">
        আগে থেকেই আছে? <Link className="font-medium text-brand underline" href="/login">লগইন</Link>
      </p>
      <p className="mt-3 text-xs text-muted">অ্যাকাউন্ট খুললে আপনি <Link className="underline" href="/terms">ব্যবহারের শর্ত</Link> ও <Link className="underline" href="/privacy">গোপনীয়তা নীতি</Link> মেনে নিচ্ছেন।</p>
    </>
  );
}
