import { v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import { mutation, query, type QueryCtx } from "./_generated/server";
import { requireAdmin, requireListing, requireLoanAs, requireUser } from "./lib/access";
import { blocksRange, checkDateRange, fail, utcDate } from "./lib/rules";
import { queueDelivery } from "./deliveries";

const loanArg = { loanId: v.id("loans") };

async function refuseIfBooked(ctx: QueryCtx, wanted: Pick<Doc<"loans">, "listingId" | "startDate" | "endDate">) {
  const approved = await ctx.db
    .query("loans")
    .withIndex("by_listing_status", (q) => q.eq("listingId", wanted.listingId).eq("status", "approved"))
    .collect();
  if (approved.some((loan) => blocksRange(loan, wanted))) fail("CONFLICT", "This tool is already booked for those dates.");
}

function requireStatus(loan: Doc<"loans">, status: Doc<"loans">["status"]) {
  if (loan.status !== status) fail("CONFLICT", `This request is already ${loan.status}.`);
}

export const request = mutation({
  args: { listingId: v.id("listings"), startDate: v.string(), endDate: v.string() },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const listing = await requireListing(ctx, args.listingId);
    if (listing.ownerId === user._id) fail("INVALID", "You already own this tool.");
    checkDateRange(args.startDate, args.endDate);
    await refuseIfBooked(ctx, args);
    const pending = await ctx.db
      .query("loans")
      .withIndex("by_listing_status", (q) => q.eq("listingId", args.listingId).eq("status", "pending"))
      .collect();
    if (pending.some((loan) => loan.borrowerId === user._id)) fail("CONFLICT", "You already have a request waiting for this tool.");
    const loanId = await ctx.db.insert("loans", {
      ...args,
      borrowerId: user._id,
      lenderId: listing.ownerId,
      status: "pending",
    });
    await queueDelivery(ctx, loanId, "requested");
    return loanId;
  },
});

// Convex mutations are serializable, so two competing approvals cannot both pass this check.
export const approve = mutation({
  args: loanArg,
  handler: async (ctx, { loanId }) => {
    const user = await requireUser(ctx);
    const loan = await requireLoanAs(ctx, loanId, "lenderId", user._id);
    requireStatus(loan, "pending");
    if (loan.endDate < utcDate()) fail("CONFLICT", "The dates for this request have passed.");
    await refuseIfBooked(ctx, loan);
    await ctx.db.patch("loans", loanId, { status: "approved" });
    await queueDelivery(ctx, loanId, "approved");
  },
});

export const decline = mutation({
  args: loanArg,
  handler: async (ctx, { loanId }) => {
    const user = await requireUser(ctx);
    requireStatus(await requireLoanAs(ctx, loanId, "lenderId", user._id), "pending");
    await ctx.db.patch("loans", loanId, { status: "declined" });
    await queueDelivery(ctx, loanId, "declined");
  },
});

export const cancel = mutation({
  args: loanArg,
  handler: async (ctx, { loanId }) => {
    const user = await requireUser(ctx);
    requireStatus(await requireLoanAs(ctx, loanId, "borrowerId", user._id), "pending");
    await ctx.db.patch("loans", loanId, { status: "cancelled" });
    await queueDelivery(ctx, loanId, "cancelled");
  },
});

export const markReturned = mutation({
  args: loanArg,
  handler: async (ctx, { loanId }) => {
    const user = await requireUser(ctx);
    requireStatus(await requireLoanAs(ctx, loanId, "lenderId", user._id), "approved");
    await ctx.db.patch("loans", loanId, { status: "returned" });
    await queueDelivery(ctx, loanId, "returned");
  },
});

async function toView(ctx: QueryCtx, loan: Doc<"loans">) {
  const [listing, borrower, lender, deliveries] = await Promise.all([
    ctx.db.get("listings", loan.listingId),
    ctx.db.get("users", loan.borrowerId),
    ctx.db.get("users", loan.lenderId),
    ctx.db.query("deliveries").withIndex("by_loan", (q) => q.eq("loanId", loan._id)).order("desc").take(5),
  ]);
  return {
    _id: loan._id,
    toolName: listing?.name ?? "Removed tool",
    borrowerName: borrower?.name ?? "Neighbour",
    lenderName: lender?.name ?? "Neighbour",
    startDate: loan.startDate,
    endDate: loan.endDate,
    status: loan.status,
    overdue: loan.status === "approved" && loan.endDate < utcDate(),
    activity: deliveries.map(({ kind, status, updatedAt }) => ({ kind, status, updatedAt })),
  };
}

export const myRequests = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const loans = await ctx.db.query("loans").withIndex("by_borrower", (q) => q.eq("borrowerId", user._id)).order("desc").take(100);
    return await Promise.all(loans.map((loan) => toView(ctx, loan)));
  },
});

export const incoming = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const loans = await ctx.db.query("loans").withIndex("by_lender", (q) => q.eq("lenderId", user._id)).order("desc").take(100);
    return await Promise.all(loans.map((loan) => toView(ctx, loan)));
  },
});

export const all = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const loans = await ctx.db.query("loans").order("desc").take(200);
    return await Promise.all(loans.map((loan) => toView(ctx, loan)));
  },
});
