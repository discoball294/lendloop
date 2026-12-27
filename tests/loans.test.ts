import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { api } from "../convex/_generated/api";
import { NOW, setup } from "./setup";

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});
afterEach(() => vi.useRealTimers());

test("nobody borrows their own tool", async () => {
  const { lender, ask } = await setup();
  await expect(ask(lender, "2027-03-12", "2027-03-14")).rejects.toThrow("already own");
});

test.each([
  ["2027-03-14", "2027-03-12", "on or after"],
  ["2027-03-01", "2027-03-12", "already passed"],
  ["2027-02-30", "2027-03-12", "real date"],
  ["2027-03-12", "2027-04-30", "up to 30 days"],
])("dates %s to %s are refused", async (start, end, message) => {
  const { borrower, ask } = await setup();
  await expect(ask(borrower, start, end)).rejects.toThrow(message);
});

test("of two competing requests only one can be approved", async () => {
  const { lender, borrower, other, ask } = await setup();
  const first = await ask(borrower, "2027-03-12", "2027-03-14");
  const second = await ask(other, "2027-03-14", "2027-03-16");
  await lender.mutation(api.loans.approve, { loanId: first });
  await expect(lender.mutation(api.loans.approve, { loanId: second })).rejects.toThrow("already booked");
});

test("a loan can start the day after another ends", async () => {
  const { lender, borrower, other, ask } = await setup();
  await lender.mutation(api.loans.approve, { loanId: await ask(borrower, "2027-03-12", "2027-03-14") });
  await expect(ask(other, "2027-03-14", "2027-03-15")).rejects.toThrow("already booked");
  await lender.mutation(api.loans.approve, { loanId: await ask(other, "2027-03-15", "2027-03-16") });
});

test("a late tool stays unavailable until it is returned", async () => {
  const { t, lender, borrower, other, ask } = await setup();
  const loanId = await ask(borrower, "2027-03-10", "2027-03-11");
  await lender.mutation(api.loans.approve, { loanId });
  vi.setSystemTime(new Date("2027-03-15T09:00:00Z"));
  expect((await borrower.query(api.loans.myRequests, {}))[0].overdue).toBe(true);
  expect(await t.query(api.listings.listPublic, {})).toEqual([]);
  await expect(ask(other, "2027-03-20", "2027-03-21")).rejects.toThrow("already booked");
  await lender.mutation(api.loans.markReturned, { loanId });
  await ask(other, "2027-03-20", "2027-03-21");
});

test("a waiting request shows only to the person who sent it", async () => {
  const { borrower, other, ask } = await setup();
  await ask(borrower, "2027-03-12", "2027-03-14");
  expect((await borrower.query(api.listings.browse, {}))[0].requestedByMe).toBe(true);
  expect((await other.query(api.listings.browse, {}))[0].requestedByMe).toBe(false);
});

test("a decided request cannot be decided again", async () => {
  const { lender, borrower, ask } = await setup();
  const loanId = await ask(borrower, "2027-03-12", "2027-03-14");
  await lender.mutation(api.loans.decline, { loanId });
  await expect(lender.mutation(api.loans.approve, { loanId })).rejects.toThrow("already declined");
});

test("an owner cannot remove a tool on loan, and removal declines waiting requests", async () => {
  const { lender, borrower, other, listingId, ask } = await setup();
  const loanId = await ask(borrower, "2027-03-12", "2027-03-14");
  await lender.mutation(api.loans.approve, { loanId });
  await ask(other, "2027-03-20", "2027-03-21");
  await expect(lender.mutation(api.listings.remove, { listingId })).rejects.toThrow("approved loan");
  await lender.mutation(api.loans.markReturned, { loanId });
  await lender.mutation(api.listings.remove, { listingId });
  expect((await other.query(api.loans.myRequests, {}))[0].status).toBe("declined");
});
