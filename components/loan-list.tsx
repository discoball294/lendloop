"use client";

import { useMutation } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { api } from "@/convex/_generated/api";
import { formatDate, formatRange, timeAgo } from "@/lib/dates";
import { ConfirmButton } from "./confirm-button";
import { useAction } from "./use-action";

type Loan = FunctionReturnType<typeof api.loans.all>[number];
type View = "borrower" | "lender" | "admin";

function statusText(loan: Loan, view: View): string {
  if (loan.overdue) return `Due back ${formatDate(loan.endDate)}, now late`;
  switch (loan.status) {
    case "pending":
      return view === "lender" ? "Waiting for your answer" : `Waiting for ${loan.lenderName}`;
    case "approved":
      return "Approved";
    case "declined":
      return "Declined";
    case "cancelled":
      return "Cancelled";
    case "returned":
      return "Returned";
  }
}

function activityText(loan: Loan, view: View): string {
  const { kind, status, updatedAt } = loan.activity[0];
  const toLender = kind === "requested" || kind === "cancelled";
  const isViewer = view === (toLender ? "lender" : "borrower");
  const who = isViewer ? "you" : toLender ? loan.lenderName : loan.borrowerName;
  const what = `${kind === "reminder" ? "Reminder" : "Email"} to ${who}`;
  if (status === "sent") return `${what} sent ${timeAgo(updatedAt)}`;
  return status === "failed" ? `${what} could not be sent` : `${what} is waiting to send`;
}

function LenderActions({ loan }: { loan: Loan }) {
  const approve = useMutation(api.loans.approve);
  const decline = useMutation(api.loans.decline);
  const markReturned = useMutation(api.loans.markReturned);
  const { busy, error, run } = useAction();
  const about = `${loan.toolName} for ${loan.borrowerName}`;
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap gap-3">
        {loan.status === "pending" && (
          <>
            <button className="button primary" aria-label={`Approve ${about}`} disabled={busy} onClick={() => run(() => approve({ loanId: loan._id }))}>Approve</button>
            <button className="button" aria-label={`Decline ${about}`} disabled={busy} onClick={() => run(() => decline({ loanId: loan._id }))}>Decline</button>
          </>
        )}
        {loan.status === "approved" && (
          <button className="button" aria-label={`Mark returned: ${about}`} disabled={busy} onClick={() => run(() => markReturned({ loanId: loan._id }))}>Mark returned</button>
        )}
      </div>
      {error && <p role="alert" className="error">{error}</p>}
    </div>
  );
}

export function LoanList({ loans, view }: { loans: Loan[]; view: View }) {
  const cancel = useMutation(api.loans.cancel);
  return (
    <ul className="rows">
      {loans.map((loan) => (
        <li key={loan._id} className="grid gap-4 py-5 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_auto]">
          <div>
            <h2 className="tool-name">{loan.toolName}</h2>
            <p>Loan dates: {formatRange(loan.startDate, loan.endDate)}</p>
          </div>
          <div>
            <p className={loan.overdue ? "font-semibold text-late" : "font-semibold"}>{statusText(loan, view)}</p>
            <p>
              {view === "borrower" && `Lent by ${loan.lenderName}`}
              {view === "lender" && `Asked by ${loan.borrowerName}`}
              {view === "admin" && `${loan.lenderName} to ${loan.borrowerName}`}
            </p>
            {loan.activity[0] && <p className="text-sm">{activityText(loan, view)}</p>}
          </div>
          {view === "lender" && <LenderActions loan={loan} />}
          {view === "borrower" && loan.status === "pending" && (
            <ConfirmButton label="Cancel" confirmLabel="Cancel request" about={`request for ${loan.toolName}`} onConfirm={() => cancel({ loanId: loan._id })} />
          )}
        </li>
      ))}
    </ul>
  );
}
