import { requireStudent } from "@/lib/auth/session";
import { Logo } from "@/components/brand/Logo";
import { SyncAgent } from "@/components/pwa/SyncAgent";
import { StudentNav } from "@/components/ui/StudentNav";

export default async function StudentLayout({ children }: { children: React.ReactNode }) {
  const { profile, user } = await requireStudent();
  // Onboarding page renders its own full-screen layout without the nav.
  if (!profile.onboarded) return <>{children}</>;
  return (
    <div className="mx-auto min-h-dvh max-w-6xl md:grid md:grid-cols-[220px_1fr]">
      <aside className="hidden border-r border-line md:block">
        <div className="p-5"><Logo size={30} /></div>
        <StudentNav />
      </aside>
      <div className="pb-20 md:pb-0">
        <header className="flex items-center justify-between px-5 py-4 md:hidden"><Logo size={28} /></header>
        <SyncAgent userId={user.id} />
        {children}
      </div>
      <div className="md:hidden"><StudentNav /></div>
    </div>
  );
}
