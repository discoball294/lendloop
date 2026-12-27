"use client";

import { useMutation } from "convex/react";
import { useState, type FormEvent } from "react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useAction } from "./use-action";

type Props = { listingId: Id<"listings">; toolName: string; lenderName: string; today: string; onDone: (sent: boolean) => void };

export function RequestForm({ listingId, toolName, lenderName, today, onDone }: Props) {
  const request = useMutation(api.loans.request);
  const { busy, error, run } = useAction();
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (await run(() => request({ listingId, startDate, endDate }))) onDone(true);
  }

  return (
    <form onSubmit={submit} aria-label={`Borrow ${toolName}`} className="mt-5 grid gap-4 bg-field p-4 sm:p-5">
      <div className="flex flex-wrap gap-4">
        <label className="field">
          Pick up
          <input type="date" required autoFocus min={today} value={startDate} onChange={(event) => {
            setStartDate(event.target.value);
            if (endDate && endDate < event.target.value) setEndDate("");
          }} />
        </label>
        <label className="field">
          Return
          <input type="date" required min={startDate} value={endDate} onChange={(event) => setEndDate(event.target.value)} />
        </label>
      </div>
      <p className="text-sm">{lenderName} decides. The dates are not booked until they approve. Loans can last up to 30 days.</p>
      {error && <p role="alert" className="error">{error}</p>}
      <div className="flex flex-wrap gap-3">
        <button className="button primary" disabled={busy}>{busy ? "Sending" : "Send request"}</button>
        <button type="button" className="button" onClick={() => onDone(false)}>Close</button>
      </div>
    </form>
  );
}
