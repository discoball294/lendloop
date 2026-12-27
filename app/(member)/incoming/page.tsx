"use client";

import { useQuery } from "convex/react";
import { LoanList } from "@/components/loan-list";
import { api } from "@/convex/_generated/api";

export default function IncomingPage() {
  const loans = useQuery(api.loans.incoming, {});
  return (
    <div className="grid gap-6">
      <h1>Incoming requests</h1>
      {loans === undefined && <p role="status">Loading requests</p>}
      {loans?.length === 0 && <p>Nobody has asked for your tools yet.</p>}
      {loans && loans.length > 0 && <LoanList loans={loans} view="lender" />}
    </div>
  );
}
