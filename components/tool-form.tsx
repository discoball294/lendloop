"use client";

import { useState, type FormEvent } from "react";
import { categories, conditions, type Category, type Condition } from "@/lib/options";
import { useAction } from "./use-action";

export type ToolInput = { name: string; category: Category; condition: Condition; description: string };
const blank: ToolInput = { name: "", category: "power tools", condition: "good", description: "" };

type Props = { initial?: ToolInput; submitLabel: string; onSave: (input: ToolInput) => Promise<unknown>; onClose: () => void };

export function ToolForm({ initial = blank, submitLabel, onSave, onClose }: Props) {
  const [input, setInput] = useState(initial);
  const { busy, error, run } = useAction();
  const set = (change: Partial<ToolInput>) => setInput((current) => ({ ...current, ...change }));

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (await run(() => onSave(input))) onClose();
  }

  return (
    <form onSubmit={submit} className="grid max-w-2xl gap-4 bg-field p-4 sm:p-5">
      <label className="field">
        Name
        <input required autoFocus maxLength={60} value={input.name} onChange={(event) => set({ name: event.target.value })} />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="field">
          Category
          <select value={input.category} onChange={(event) => set({ category: event.target.value as Category })}>
            {categories.map((name) => <option key={name}>{name}</option>)}
          </select>
        </label>
        <label className="field">
          Condition
          <select value={input.condition} onChange={(event) => set({ condition: event.target.value as Condition })}>
            {conditions.map((name) => <option key={name}>{name}</option>)}
          </select>
        </label>
      </div>
      <label className="field">
        Description
        <textarea required rows={3} maxLength={280} value={input.description} onChange={(event) => set({ description: event.target.value })} />
      </label>
      <p className="text-sm">Say what is included and anything a borrower should bring. Leave out your address and phone number.</p>
      {error && <p role="alert" className="error">{error}</p>}
      <div className="flex flex-wrap gap-3">
        <button className="button primary" disabled={busy}>{busy ? "Saving" : submitLabel}</button>
        <button type="button" className="button" onClick={onClose}>Close</button>
      </div>
    </form>
  );
}
