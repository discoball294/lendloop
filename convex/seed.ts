import { internalMutation } from "./_generated/server";
import { fail } from "./lib/rules";

const tools = [
  ["Cordless drill", "power tools", "good", "18V with two batteries and a charger."],
  ["Orbital sander", "power tools", "worn", "Works well. Bring your own sanding discs."],
  ["Socket set", "hand tools", "like new", "Metric, 8 to 24 mm, in a case."],
  ["Hedge trimmer", "garden", "good", "Electric, 50 cm blade. Extension lead included."],
  ["Pasta machine", "kitchen", "good", "Hand crank, with a clamp for the table."],
  ["Four-person tent", "camping", "good", "Pegs and groundsheet included."],
] as const;

// Demo data for a fresh deployment: npx convex run seed:demo
export const demo = internalMutation({
  args: {},
  handler: async (ctx) => {
    if (await ctx.db.query("listings").first()) fail("CONFLICT", "There are already listings here.");
    const ownerId = await ctx.db.insert("users", {
      tokenIdentifier: "seed|marta",
      name: "Marta",
      email: "marta@example.com",
      role: "user",
      trustedLender: true,
    });
    for (const [name, category, condition, description] of tools) {
      await ctx.db.insert("listings", { ownerId, name, category, condition, description, removed: false });
    }
  },
});
