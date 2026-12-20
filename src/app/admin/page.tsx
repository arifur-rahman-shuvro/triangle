import { requireRole, STAFF_ROLES } from "@/lib/auth/session";

export default async function AdminHome() {
  const { roles } = await requireRole([...STAFF_ROLES]);
  return (
    <main>
      <h1 className="text-2xl font-bold">অ্যাডমিন ড্যাশবোর্ড</h1>
      <p className="mt-2 text-sm text-muted">আপনার ভূমিকা: {roles.join(", ")}</p>
      <p className="mt-4 text-sm text-muted">কারিকুলাম ম্যানেজার ও প্রশ্ন CMS পরবর্তী ধাপে (M2) যুক্ত হবে।</p>
    </main>
  );
}
