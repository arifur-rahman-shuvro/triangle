import Link from "next/link";
import { requireRole, STAFF_ROLES, type AppRole } from "@/lib/auth/session";
import { Logo } from "@/components/brand/Logo";

export const metadata = { title: "অ্যাডমিন" };

const NAV: { href: string; label: string; roles: AppRole[] }[] = [
  { href: "/admin", label: "ড্যাশবোর্ড", roles: [...STAFF_ROLES] },
  { href: "/admin/students", label: "শিক্ষার্থী", roles: ["super_admin", "academic_admin", "support"] },
  { href: "/admin/curriculum", label: "কারিকুলাম", roles: ["super_admin", "academic_admin"] },
  { href: "/admin/questions", label: "প্রশ্নব্যাংক", roles: ["super_admin", "academic_admin", "question_editor", "reviewer"] },
  { href: "/admin/quality", label: "প্রশ্নের মান", roles: ["super_admin", "academic_admin", "reviewer"] },
  { href: "/admin/exams", label: "মক পরীক্ষা", roles: ["super_admin", "academic_admin", "exam_manager"] },
  { href: "/admin/announcements", label: "ঘোষণা", roles: ["super_admin", "academic_admin", "support"] },
  { href: "/admin/reports", label: "রিপোর্ট", roles: ["super_admin", "academic_admin", "question_editor", "reviewer", "support"] },
  { href: "/admin/team", label: "দল ও ভূমিকা", roles: ["super_admin"] },
  { href: "/admin/ai", label: "এআই", roles: ["super_admin"] },
  { href: "/admin/system", label: "সিস্টেম", roles: ["super_admin"] },
  { href: "/admin/audit", label: "অডিট লগ", roles: ["super_admin"] },
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  // Server-side RBAC. The menu below is only a convenience; every page and action re-checks roles.
  const { roles } = await requireRole([...STAFF_ROLES]);
  return (
    <div className="min-h-dvh">
      <header className="border-b border-line bg-surface px-5 py-3">
        <div className="mx-auto flex max-w-6xl items-center justify-between">
          <div className="flex items-center gap-3"><Logo size={26} /><span className="rounded-md bg-navy px-2 py-0.5 text-xs text-canvas">অ্যাডমিন</span></div>
          <Link href="/app" className="text-sm text-muted">শিক্ষার্থী ভিউ</Link>
        </div>
        <nav aria-label="অ্যাডমিন মেনু" className="mx-auto mt-3 flex max-w-6xl gap-1 overflow-x-auto">
          {NAV.filter((n) => n.roles.some((r) => roles.includes(r))).map((n) => (
            <Link key={n.href} href={n.href} className="whitespace-nowrap rounded-lg px-3 py-2 text-sm hover:bg-surface-2">{n.label}</Link>
          ))}
        </nav>
      </header>
      <div className="mx-auto max-w-6xl px-5 py-5">{children}</div>
    </div>
  );
}
