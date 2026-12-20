import { Logo } from "@/components/brand/Logo";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-5 py-10">
      <div className="mb-8"><Logo size={36} /></div>
      <p className="mb-6 text-muted">বুঝি → অনুশীলন করি → আয়ত্ত করি</p>
      <div className="rounded-[var(--radius-card)] border border-line bg-surface p-6">{children}</div>
    </main>
  );
}
