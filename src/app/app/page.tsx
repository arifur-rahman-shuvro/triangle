import { redirect } from "next/navigation";
import { requireStudent } from "@/lib/auth/session";
import { logout } from "@/lib/auth/actions";

export const metadata = { title: "হোম" };

export default async function Dashboard() {
  const { profile } = await requireStudent();
  if (!profile.onboarded) redirect("/app/onboarding");
  return (
    <main className="space-y-5 px-5 py-4">
      <section>
        <p className="text-sm text-muted">{profile.track?.toUpperCase()} · শ্রেণি {profile.class_level} · {profile.group_name}</p>
        <h1 className="text-2xl font-bold">হ্যালো, {profile.display_name}</h1>
      </section>
      <section className="rounded-[var(--radius-card)] border border-line bg-surface p-5">
        <h2 className="font-semibold">শুরু করার জন্য প্রস্তুত</h2>
        <p className="mt-1 text-sm text-muted">
          সিলেবাস ও প্রশ্নব্যাংক এখনো যুক্ত হয়নি। প্রশ্ন প্রকাশিত হলে এখানে আপনার অগ্রগতি, দুর্বল টপিক ও
          পুনরায় দেখার তালিকা দেখা যাবে। কোনো সংখ্যা বা চার্ট আগে থেকে বানানো দেখানো হবে না।
        </p>
      </section>
      <form action={logout}>
        <button className="h-11 rounded-xl border border-line px-4 text-sm">লগআউট</button>
      </form>
    </main>
  );
}
