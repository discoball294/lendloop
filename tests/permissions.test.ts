import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { api, internal } from "../convex/_generated/api";
import { drill, NOW, setup } from "./setup";

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});
afterEach(() => vi.useRealTimers());

test("the public list has only names and categories", async () => {
  const { t } = await setup();
  expect(await t.query(api.listings.listPublic, {})).toEqual([{ name: "Cordless drill", category: "power tools" }]);
});

test("signed-out visitors cannot use member functions", async () => {
  const { t, listingId } = await setup();
  await expect(t.query(api.listings.browse, {})).rejects.toThrow("Sign in");
  await expect(t.query(api.loans.myRequests, {})).rejects.toThrow("Sign in");
  await expect(t.mutation(api.listings.create, drill)).rejects.toThrow("Sign in");
  await expect(t.mutation(api.listings.remove, { listingId })).rejects.toThrow("Sign in");
});

test("browsing never exposes an email address", async () => {
  const { borrower } = await setup();
  expect(JSON.stringify(await borrower.query(api.listings.browse, {}))).not.toContain("@");
});

test("only the owner edits a listing", async () => {
  const { lender, other, admin, listingId } = await setup();
  const change = { listingId, ...drill, name: "Hammer drill" };
  await expect(other.mutation(api.listings.update, change)).rejects.toThrow("your own tools");
  await expect(admin.mutation(api.listings.update, change)).rejects.toThrow("your own tools");
  await lender.mutation(api.listings.update, change);
  expect((await lender.query(api.listings.mine, {}))[0].name).toBe("Hammer drill");
});

test("a listing is removed by its owner or an admin, nobody else", async () => {
  const { t, other, admin, listingId } = await setup();
  await expect(other.mutation(api.listings.remove, { listingId })).rejects.toThrow("your own tools");
  await admin.mutation(api.listings.remove, { listingId });
  expect(await t.query(api.listings.listPublic, {})).toEqual([]);
});

test("only the lender decides and only the borrower cancels", async () => {
  const { lender, borrower, other, admin, ask } = await setup();
  const loanId = await ask(borrower, "2027-03-12", "2027-03-14");
  for (const stranger of [borrower, other, admin]) {
    await expect(stranger.mutation(api.loans.approve, { loanId })).rejects.toThrow("not found");
    await expect(stranger.mutation(api.loans.decline, { loanId })).rejects.toThrow("not found");
  }
  await expect(lender.mutation(api.loans.cancel, { loanId })).rejects.toThrow("not found");
  await lender.mutation(api.loans.approve, { loanId });
  await expect(borrower.mutation(api.loans.markReturned, { loanId })).rejects.toThrow("not found");
  await lender.mutation(api.loans.markReturned, { loanId });
  expect((await borrower.query(api.loans.myRequests, {}))[0].status).toBe("returned");
});

test("people see only their own loans", async () => {
  const { borrower, other, admin, ask } = await setup();
  await ask(borrower, "2027-03-12", "2027-03-14");
  expect(await other.query(api.loans.myRequests, {})).toEqual([]);
  expect(await other.query(api.loans.incoming, {})).toEqual([]);
  await expect(other.query(api.loans.all, {})).rejects.toThrow("Only an admin");
  expect(await admin.query(api.loans.all, {})).toHaveLength(1);
});

test("only an admin grants trusted lender, and signing in again keeps the role", async () => {
  const { lender, admin } = await setup();
  await expect(lender.mutation(api.users.setTrustedLender, { userId: lender.id, trusted: true })).rejects.toThrow("Only an admin");
  await admin.mutation(api.users.setTrustedLender, { userId: lender.id, trusted: true });
  await admin.mutation(api.users.store, {});
  expect((await lender.query(api.users.me, {}))?.trustedLender).toBe(true);
  expect((await admin.query(api.users.me, {}))?.role).toBe("admin");
});

test("makeAdmin promotes one matching user", async () => {
  const { t, other } = await setup();
  await expect(t.mutation(internal.users.makeAdmin, { email: "nobody@example.com" })).rejects.toThrow("found 0");
  await t.mutation(internal.users.makeAdmin, { email: "omar@example.com" });
  expect((await other.query(api.users.me, {}))?.role).toBe("admin");
});
