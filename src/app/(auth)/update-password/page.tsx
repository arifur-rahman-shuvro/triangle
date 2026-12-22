import { AuthForm } from "@/components/ui/AuthForm";
import { updatePassword } from "@/lib/auth/actions";
import { requireUser } from "@/lib/auth/session";

export const metadata = { title: "নতুন পাসওয়ার্ড" };

export default async function UpdatePasswordPage() {
  await requireUser();
  return (
    <>
      <h1 className="mb-4 text-xl font-bold">নতুন পাসওয়ার্ড</h1>
      <AuthForm action={updatePassword} submitLabel="সংরক্ষণ করুন" fields={[
        { name: "password", label: "নতুন পাসওয়ার্ড", type: "password", autoComplete: "new-password" },
        { name: "confirm", label: "আবার লিখুন", type: "password", autoComplete: "new-password" },
      ]} />
    </>
  );
}
