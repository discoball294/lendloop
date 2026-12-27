"use client";

import { useMutation, useQuery } from "convex/react";
import { ConfirmButton } from "@/components/confirm-button";
import { LoanList } from "@/components/loan-list";
import { useAction } from "@/components/use-action";
import { api } from "@/convex/_generated/api";

// The check here only decides what to show. Convex refuses non-admins on every call.
export default function AdminPage() {
  const me = useQuery(api.users.me, {});
  if (me && me.role !== "admin") return <h1>This page is for admins</h1>;
  return me ? <AdminTools /> : null;
}

function AdminTools() {
  const tools = useQuery(api.listings.browse, {});
  const loans = useQuery(api.loans.all, {});
  const remove = useMutation(api.listings.remove);
  const setTrusted = useMutation(api.users.setTrustedLender);
  const { busy, error, run } = useAction();
  const lenders = [...new Map(tools?.map((tool) => [tool.lender._id, tool.lender])).values()];

  return (
    <div className="grid gap-12">
      <h1>Admin</h1>
      <section className="grid gap-4">
        <h2 className="text-2xl">Lenders</h2>
        {error && <p role="alert" className="error">{error}</p>}
        <ul className="rows">
          {lenders.map((lender) => (
            <li key={lender._id} className="flex flex-wrap items-center justify-between gap-4 py-4">
              <p><strong>{lender.name}</strong>{lender.trusted && ", trusted lender"}</p>
              <button className="button" disabled={busy} aria-label={`${lender.trusted ? "Remove trusted status from" : "Mark as trusted:"} ${lender.name}`} onClick={() => run(() => setTrusted({ userId: lender._id, trusted: !lender.trusted }))}>
                {lender.trusted ? "Remove trusted status" : "Mark as trusted"}
              </button>
            </li>
          ))}
        </ul>
      </section>
      <section className="grid gap-4">
        <h2 className="text-2xl">Listings</h2>
        <ul className="rows">
          {tools?.map((tool) => (
            <li key={tool._id} className="flex flex-wrap items-center justify-between gap-4 py-4">
              <p><strong>{tool.name}</strong>, {tool.lender.name}</p>
              <ConfirmButton label="Remove" confirmLabel="Remove listing" about={tool.name} onConfirm={() => remove({ listingId: tool._id })} />
            </li>
          ))}
        </ul>
      </section>
      <section className="grid gap-4">
        <h2 className="text-2xl">All loans</h2>
        {loans?.length === 0 ? <p>No loans yet.</p> : loans && <LoanList loans={loans} view="admin" />}
      </section>
    </div>
  );
}
