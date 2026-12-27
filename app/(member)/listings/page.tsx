"use client";

import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { ConfirmButton } from "@/components/confirm-button";
import { ToolForm } from "@/components/tool-form";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";

export default function ListingsPage() {
  const tools = useQuery(api.listings.mine, {});
  const create = useMutation(api.listings.create);
  const update = useMutation(api.listings.update);
  const remove = useMutation(api.listings.remove);
  const [editing, setEditing] = useState<Id<"listings"> | "new" | null>(null);

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1>My listings</h1>
        {editing !== "new" && <button className="button primary" onClick={() => setEditing("new")}>List a tool</button>}
      </div>
      {editing === "new" && <ToolForm submitLabel="List tool" onSave={(input) => create(input)} onClose={() => setEditing(null)} />}
      {tools === undefined && <p role="status">Loading your tools</p>}
      {tools?.length === 0 && editing !== "new" && <p>You have not listed anything yet.</p>}
      <ul className="rows">
        {tools?.map((tool) => (
          <li key={tool._id} className="py-5">
            {editing === tool._id ? (
              <ToolForm
                initial={{ name: tool.name, category: tool.category, condition: tool.condition, description: tool.description }}
                submitLabel="Save changes"
                onSave={(input) => update({ listingId: tool._id, ...input })}
                onClose={() => setEditing(null)}
              />
            ) : (
              <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_auto]">
                <div>
                  <h2 className="tool-name">{tool.name}</h2>
                  <p className="max-w-[60ch]">{tool.description}</p>
                  <p className="mt-1 text-sm first-letter:uppercase">{tool.category}. Condition: {tool.condition}. {tool.available ? "Available today." : "Out today."}</p>
                </div>
                <div className="flex flex-wrap items-start gap-3">
                  <button className="button" aria-label={`Edit ${tool.name}`} onClick={() => setEditing(tool._id)}>Edit</button>
                  <ConfirmButton label="Delete" confirmLabel="Delete tool" about={tool.name} onConfirm={() => remove({ listingId: tool._id })} />
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
