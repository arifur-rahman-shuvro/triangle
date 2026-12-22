"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, Home, Search, Timer, TrendingUp } from "lucide-react";

const items = [
  { href: "/app", label: "হোম", icon: Home },
  { href: "/app/practice", label: "অনুশীলন", icon: BookOpen },
  { href: "/app/bank", label: "প্রশ্নব্যাংক", icon: Search },
  { href: "/app/mock", label: "মক টেস্ট", icon: Timer },
  { href: "/app/progress", label: "অগ্রগতি", icon: TrendingUp },
];

export function StudentNav() {
  const path = usePathname();
  return (
    <nav aria-label="প্রধান মেনু"
      className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] md:static md:border-0 md:pb-0">
      <ul className="mx-auto flex max-w-xl justify-around md:max-w-none md:flex-col md:gap-1 md:p-3">
        {items.map(({ href, label, icon: Icon }) => {
          const active = href === "/app" ? path === href : path.startsWith(href);
          return (
            <li key={href} className="flex-1 md:flex-none">
              <Link href={href} aria-current={active ? "page" : undefined}
                className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs md:min-h-11 md:flex-row md:justify-start md:gap-3 md:rounded-xl md:px-3 md:text-sm ${
                  active ? "font-semibold text-brand md:bg-brand/10" : "text-muted"}`}>
                <Icon size={22} aria-hidden /> {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
