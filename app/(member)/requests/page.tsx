"use client";

import { useQuery } from "convex/react";
import { LoanList } from "@/components/loan-list";
import { api } from "@/convex/_generated/api";

export default function RequestsPage() {
  const loans = useQuery(api.loans.myRequests, {});
  return (
    <div className="grid gap-6">
      <h1>My requests</h1>
      {loans === undefined && <p role="status">Loading requests</p>}
      {loans?.length === 0 && <p>You have not asked to borrow anything yet.</p>}
      {loans && loans.length > 0 && <LoanList loans={loans} view="borrower" />}
    </div>
  );
}
