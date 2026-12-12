"use client";

import { useAuth, UserButton } from "@clerk/nextjs";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Mark } from "@/components/mark";

export type NavItem = { href: string; label: string };

export function SiteHeader({ items = [] }: { items?: NavItem[] }) {
  const pathname = usePathname();
  const { isSignedIn } = useAuth();
  return (
    <header className="border-b border-line">
      <a
        href="#content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-10 focus:rounded-full focus:bg-card focus:px-3 focus:py-2"
      >
        Skip to content
      </a>
      <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-6 gap-y-3 px-4 py-4">
        <Link href="/" className="flex items-center gap-2 font-serif text-2xl tracking-tight">
          <Mark />
          LendLoop
        </Link>
        <nav className="flex flex-1 flex-wrap items-center gap-x-4 gap-y-2 text-sm" aria-label="Main">
          {items.map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={active ? "font-semibold text-ink" : "text-muted hover:text-ink"}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="flex items-center gap-3">
          {isSignedIn ? (
            <UserButton />
          ) : (
            <Link href="/sign-in" className="text-sm font-medium text-oxide hover:text-oxide-dark">
              Sign in
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
