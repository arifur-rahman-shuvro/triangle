import Link from "next/link";
import { Logo } from "@/components/brand/Logo";

export default function Home() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-5 py-10">
      <Logo size={44} />
      <h1 className="mt-8 text-3xl font-bold leading-snug">SSC ও HSC-র MCQ প্রস্তুতি, সিলেবাস ধরে ধরে</h1>
      <p className="mt-3 text-muted">বুঝি → অনুশীলন করি → আয়ত্ত করি</p>
      <div className="mt-8 grid gap-3">
        <Link href="/register" className="flex h-12 items-center justify-center rounded-xl bg-brand font-semibold text-brand-ink">শুরু করুন</Link>
        <Link href="/login" className="flex h-12 items-center justify-center rounded-xl border border-line font-semibold">লগইন</Link>
      </div>
    </main>
  );
}
