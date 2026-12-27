import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, query, type QueryCtx } from "./_generated/server";
import { requireListing, requireUser } from "./lib/access";
import { categoryValidator, cleanText, conditionValidator, fail, utcDate } from "./lib/rules";
import { queueDelivery } from "./deliveries";

const fields = {
  name: v.string(),
  category: categoryValidator,
  condition: conditionValidator,
  description: v.string(),
};

function clean<T extends { name: string; description: string }>(input: T): T {
  return {
    ...input,
    name: cleanText(input.name, "Name", 60),
    description: cleanText(input.description, "Description", 280),
  };
}

async function approvedLoans(ctx: QueryCtx, listingId: Id<"listings">) {
  return await ctx.db
    .query("loans")
    .withIndex("by_listing_status", (q) => q.eq("listingId", listingId).eq("status", "approved"))
    .collect();
}

function isOut(loans: Doc<"loans">[]): boolean {
  const today = utcDate();
  return loans.some((loan) => loan.startDate <= today);
}

// Public. Returns name and category only: no IDs and no owner details.
export const listPublic = query({
  args: {},
  handler: async (ctx) => {
    const listings = await ctx.db.query("listings").withIndex("by_removed", (q) => q.eq("removed", false)).order("desc").take(100);
    const available = [];
    for (const listing of listings) {
      if (!isOut(await approvedLoans(ctx, listing._id))) available.push({ name: listing.name, category: listing.category });
    }
    return available;
  },
});

export const browse = query({
  args: { category: v.optional(categoryValidator) },
  handler: async (ctx, { category }) => {
    const user = await requireUser(ctx);
    const listings = await ctx.db.query("listings").withIndex("by_removed", (q) => q.eq("removed", false)).order("desc").take(200);
    const result = [];
    for (const listing of listings) {
      if (category && listing.category !== category) continue;
      const loans = await approvedLoans(ctx, listing._id);
      const owner = await ctx.db.get("users", listing.ownerId);
      const pending = await ctx.db
        .query("loans")
        .withIndex("by_listing_status", (q) => q.eq("listingId", listing._id).eq("status", "pending"))
        .collect();
      result.push({
        _id: listing._id,
        name: listing.name,
        category: listing.category,
        condition: listing.condition,
        description: listing.description,
        available: !isOut(loans),
        booked: loans.map(({ startDate, endDate }) => ({ startDate, endDate })),
        isMine: listing.ownerId === user._id,
        requestedByMe: pending.some((loan) => loan.borrowerId === user._id),
        lender: { _id: listing.ownerId, name: owner?.name ?? "Neighbour", trusted: owner?.trustedLender ?? false },
      });
    }
    return result;
  },
});

export const mine = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const listings = await ctx.db
      .query("listings")
      .withIndex("by_owner", (q) => q.eq("ownerId", user._id).eq("removed", false))
      .order("desc")
      .collect();
    return await Promise.all(
      listings.map(async (listing) => ({ ...listing, available: !isOut(await approvedLoans(ctx, listing._id)) })),
    );
  },
});

export const create = mutation({
  args: fields,
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    return await ctx.db.insert("listings", { ...clean(args), ownerId: user._id, removed: false });
  },
});

export const update = mutation({
  args: { listingId: v.id("listings"), ...fields },
  handler: async (ctx, { listingId, ...input }) => {
    const user = await requireUser(ctx);
    const listing = await requireListing(ctx, listingId);
    if (listing.ownerId !== user._id) fail("FORBIDDEN", "You can only edit your own tools.");
    await ctx.db.patch("listings", listingId, clean(input));
  },
});

// Listings are hidden, not erased, so past loans still make sense.
export const remove = mutation({
  args: { listingId: v.id("listings") },
  handler: async (ctx, { listingId }) => {
    const user = await requireUser(ctx);
    const listing = await requireListing(ctx, listingId);
    const isAdmin = user.role === "admin";
    if (listing.ownerId !== user._id && !isAdmin) fail("FORBIDDEN", "You can only remove your own tools.");
    // An admin may pull a listing mid-loan. The loan stays open so it can be marked returned.
    if (!isAdmin && (await approvedLoans(ctx, listingId)).length > 0) {
      fail("CONFLICT", "This tool has an approved loan. Mark it as returned first.");
    }
    const pending = await ctx.db
      .query("loans")
      .withIndex("by_listing_status", (q) => q.eq("listingId", listingId).eq("status", "pending"))
      .collect();
    for (const loan of pending) {
      await ctx.db.patch("loans", loan._id, { status: "declined" });
      await queueDelivery(ctx, loan._id, "declined");
    }
    await ctx.db.patch("listings", listingId, { removed: true });
  },
});
