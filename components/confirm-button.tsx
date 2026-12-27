"use client";

import { useState } from "react";
import { useAction } from "./use-action";

type Props = { label: string; confirmLabel: string; about: string; onConfirm: () => Promise<unknown> };

// Asks once more before something that cannot be undone from the page.
export function ConfirmButton({ label, confirmLabel, about, onConfirm }: Props) {
  const [asking, setAsking] = useState(false);
  const { busy, error, run } = useAction();
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap gap-3">
        {asking ? (
          <>
            <button autoFocus className="button danger" disabled={busy} onClick={() => run(onConfirm)}>{confirmLabel}</button>
            <button className="button" onClick={() => setAsking(false)}>Keep</button>
          </>
        ) : (
          <button className="button" aria-label={`${label} ${about}`} onClick={() => setAsking(true)}>{label}</button>
        )}
      </div>
      {error && <p role="alert" className="error">{error}</p>}
    </div>
  );
}
