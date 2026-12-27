/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { api } from "../convex/_generated/api";
import schema from "../convex/schema";

const modules = import.meta.glob("../convex/**/*.*s");

export const NOW = new Date("2027-03-10T09:00:00Z");
export const drill = { name: "Cordless drill", category: "power tools", condition: "good", description: "18V, two batteries." } as const;

export async function setup() {
  const t = convexTest(schema, modules);
  const join = async (name: string) => {
    const as = t.withIdentity({ subject: name, givenName: name, email: `${name.toLowerCase()}@example.com` });
    const id = await as.mutation(api.users.store, {});
    return Object.assign(as, { id });
  };
  const [lender, borrower, other, admin] = [await join("Lena"), await join("Bo"), await join("Omar"), await join("Ada")];
  await t.run((ctx) => ctx.db.patch("users", admin.id, { role: "admin" }));
  const listingId = await lender.mutation(api.listings.create, drill);
  const ask = (as: typeof borrower, startDate: string, endDate: string) =>
    as.mutation(api.loans.request, { listingId, startDate, endDate });
  return { t, lender, borrower, other, admin, listingId, ask };
}
