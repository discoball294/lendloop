"use client";

import { SignInButton } from "@clerk/nextjs";
import { useConvexAuth } from "convex/react";
import Link from "next/link";

export function EntryButton() {
  const { isAuthenticated } = useConvexAuth();
  if (isAuthenticated) return <Link href="/tools" className="button dark">See all tools</Link>;
  return (
    <SignInButton mode="modal" forceRedirectUrl="/tools">
      <button className="button dark">Sign in to lend or borrow</button>
    </SignInButton>
  );
}
