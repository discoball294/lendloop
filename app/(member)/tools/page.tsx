"use client";

import { useQuery } from "convex/react";
import Link from "next/link";
import { useState } from "react";
import { Availability } from "@/components/availability";
import { RequestForm } from "@/components/request-form";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { localToday } from "@/lib/dates";
import { categories, type Category } from "@/lib/options";

export default function ToolsPage() {
  const [category, setCategory] = useState<Category | undefined>();
  const [openId, setOpenId] = useState<Id<"listings"> | null>(null);
  const [sentTo, setSentTo] = useState<{ tool: string; lender: string } | null>(null);
  const tools = useQuery(api.listings.browse, { category });
  const today = localToday();

  return (
    <div className="grid gap-6">
      <h1>Tools</h1>
      <div role="group" aria-label="Filter by category" className="flex flex-wrap gap-x-5">
        {[undefined, ...categories].map((name) => (
          <button key={name ?? "all"} className="filter" aria-pressed={category === name} onClick={() => setCategory(name)}>
            {name ?? "all"}
          </button>
        ))}
      </div>
      {sentTo && <p role="status" className="border border-ink px-4 py-3">Request for the {sentTo.tool.toLowerCase()} sent to {sentTo.lender}. Follow it in <Link href="/requests" className="underline">My requests</Link>.</p>}
      {tools === undefined && <p role="status">Loading tools</p>}
      {tools?.length === 0 && <p>{category ? `No ${category} listed yet.` : "No tools listed yet."} <Link href="/listings" className="underline">List one of yours</Link>.</p>}
      <ul className="rows">
        {tools?.map((tool) => (
          <li key={tool._id} className="py-6">
            <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_19rem_9rem] lg:gap-8">
              <div>
                <h2 className="tool-name">{tool.name}</h2>
                <p className="max-w-[60ch]">{tool.description}</p>
                <p className="mt-1 text-sm">
                  {tool.isMine ? "Your tool" : tool.lender.name}
                  {tool.lender.trusted && <>, <strong>trusted lender</strong></>}. Condition: {tool.condition}.
                </p>
              </div>
              <Availability booked={tool.booked} available={tool.available} today={today} />
              <div className="lg:justify-self-end">
                {tool.requestedByMe && <Link href="/requests" className="button">View request</Link>}
                {!tool.isMine && !tool.requestedByMe && openId !== tool._id && (
                  <button className="button primary" aria-label={`Ask to borrow ${tool.name}`} onClick={() => { setOpenId(tool._id); setSentTo(null); }}>
                    Ask to borrow
                  </button>
                )}
              </div>
            </div>
            {openId === tool._id && (
              <RequestForm listingId={tool._id} toolName={tool.name} lenderName={tool.lender.name} today={today} onDone={(sent) => {
                setOpenId(null);
                if (sent) setSentTo({ tool: tool.name, lender: tool.lender.name });
              }} />
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
