import { fetchQuery } from "convex/nextjs";
import { connection } from "next/server";
import { Suspense } from "react";
import { EntryButton } from "@/components/entry-button";
import { api } from "@/convex/_generated/api";
import { categories } from "@/lib/options";

async function AvailableTools() {
  await connection();
  const tools = await fetchQuery(api.listings.listPublic, {});
  if (tools.length === 0) return <p>Nothing is available right now. Sign in to list the first tool.</p>;
  const groups = categories
    .map((category) => ({ category, tools: tools.filter((tool) => tool.category === category) }))
    .filter((group) => group.tools.length > 0);
  return (
    <div className="border-t border-ink">
      {groups.map(({ category, tools: items }) => (
        <section key={category} className="grid gap-x-8 gap-y-2 border-b border-line py-5 sm:items-baseline sm:grid-cols-[10rem_1fr]">
          <h3 className="first-letter:uppercase">{category}</h3>
          <ul className="grid gap-1 text-xl font-semibold">
            {items.map((tool, index) => <li key={index}>{tool.name}</li>)}
          </ul>
        </section>
      ))}
    </div>
  );
}

export default function Home() {
  return (
    <main>
      <div className="bg-tape">
        <div className="shell grid gap-10 pb-12 pt-5 md:pb-16">
          <p className="brand">LendLoop</p>
          <div className="grid justify-items-start gap-7">
            <h1 className="text-5xl leading-none sm:text-6xl lg:text-7xl"><span className="block">Borrow what you need.</span> <span className="block">Lend what you don&rsquo;t.</span></h1>
            <p className="max-w-[44ch] text-xl">Ask a neighbour for the dates you need. They say yes or no, and you get a reminder when it is due back.</p>
            <EntryButton />
          </div>
        </div>
      </div>
      <section className="shell grid gap-5 py-12 md:py-16">
        <h2 className="text-3xl">Available now</h2>
        <Suspense fallback={<p role="status">Loading tools</p>}>
          <AvailableTools />
        </Suspense>
      </section>
    </main>
  );
}
