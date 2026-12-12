"use client";

import type { ReactNode } from "react";
import { SiteHeader } from "@/components/site-header";
import { useReadyUser } from "@/components/use-ready-user";

export function BoardShell({ children }: { children: ReactNode }) {
  const { me } = useReadyUser();
  const items = [
    { href: "/tools", label: "Board" },
    { href: "/me/listings", label: "My listings" },
    { href: "/me/requests", label: "My requests" },
    { href: "/me/incoming", label: "Incoming" },
  ];
  if (me?.role === "admin") items.push({ href: "/admin", label: "Admin" });

  return (
    <div className="min-h-screen">
      <SiteHeader items={items} />
      <main id="content" className="mx-auto max-w-5xl px-4 py-8">
        {children}
      </main>
    </div>
  );
}
