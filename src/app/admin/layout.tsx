import Link from "next/link";
import { requireRole, STAFF_ROLES } from "@/lib/auth/session";
import { Logo } from "@/components/brand/Logo";

export const metadata = { title: "অ্যাডমিন" };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  // Server-side RBAC: any staff role may enter; each page/action narrows further.
  const { roles } = await requireRole([...STAFF_ROLES]);
  return (
    <div className="min-h-dvh">
      <header className="flex items-center justify-between border-b border-line bg-surface px-5 py-3">
        <div className="flex items-center gap-3"><Logo size={26} /><span className="rounded-md bg-navy px-2 py-0.5 text-xs text-canvas">অ্যাডমিন</span></div>
        <Link href="/app" className="text-sm text-muted">শিক্ষার্থী ভিউ</Link>
      </header>
      <div className="px-5 py-4" data-roles={roles.join(",")}>{children}</div>
    </div>
  );
}
