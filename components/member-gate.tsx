"use client";

import { SignInButton } from "@clerk/nextjs";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { useEffect, useState, type ReactNode } from "react";
import { api } from "@/convex/_generated/api";
import { errorMessage } from "./use-action";

// Waits until Convex has checked the token and the user has a row in the database.
export function MemberGate({ children }: { children: ReactNode }) {
  const { isLoading, isAuthenticated } = useConvexAuth();
  const store = useMutation(api.users.store);
  const me = useQuery(api.users.me, isAuthenticated ? {} : "skip");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isAuthenticated) store({}).catch((cause) => setError(errorMessage(cause)));
  }, [isAuthenticated, store]);

  if (error) return <p role="alert" className="error">{error}</p>;
  if (!isLoading && !isAuthenticated) {
    return (
      <div className="grid justify-items-start gap-4">
        <h1>Sign in to see this page</h1>
        <SignInButton mode="modal">
          <button className="button primary">Sign in to lend or borrow</button>
        </SignInButton>
      </div>
    );
  }
  if (!me) return <p role="status">Loading your account</p>;
  return children;
}
