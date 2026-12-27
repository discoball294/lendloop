"use client";

import { UserButton } from "@clerk/nextjs";
import { useConvexAuth, useQuery } from "convex/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { api } from "@/convex/_generated/api";

const links = [
  { href: "/tools", label: "Tools" },
  { href: "/listings", label: "My listings" },
  { href: "/requests", label: "My requests" },
  { href: "/incoming", label: "Incoming" },
];

export function MemberNav() {
  const pathname = usePathname();
  const { isAuthenticated } = useConvexAuth();
  const me = useQuery(api.users.me, isAuthenticated ? {} : "skip");
  const incoming = useQuery(api.loans.incoming, me ? {} : "skip");
  const waiting = incoming?.filter((loan) => loan.status === "pending").length ?? 0;
  const shown = me?.role === "admin" ? [...links, { href: "/admin", label: "Admin" }] : links;

  return (
    <header className="border-b border-ink">
      <div className="shell flex flex-wrap items-center justify-between gap-x-8">
        <Link href="/" className="brand">LendLoop</Link>
        <div className="flex min-h-11 items-center md:order-3">{isAuthenticated && <UserButton />}</div>
        <nav aria-label="Main" className="flex w-full flex-wrap gap-x-4 sm:gap-x-6 md:w-auto md:flex-1">
          {shown.map(({ href, label }) => (
            <Link key={href} href={href} aria-current={pathname === href ? "page" : undefined} className="nav-link">
              {label}
              {href === "/incoming" && waiting > 0 && <span className="count">{waiting}<span className="sr-only"> waiting</span></span>}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  );
}
